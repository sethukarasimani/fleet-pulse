
import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { AuthService } from './auth.service';
import { MetricEvent } from './models';

@Injectable({ providedIn: 'root' })
export class StreamService {
  readonly events = new Subject<MetricEvent>();
  readonly transport = signal('Offline');
  readonly lastEvent = signal<number | null>(null);
  readonly malformed = signal(0);
  readonly duplicates = signal(0);

  private socket: WebSocket | null = null;
  private source: EventSource | null = null;
  private timer: number | null = null;
  private seq = new Map<string, number>();
  private offset = 0;
  private failures = 0;
  private stopped = false;

  constructor(private auth: AuthService) {
    window.addEventListener('online', () => this.connect());

    window.addEventListener('offline', () => {
      this.close();
      this.transport.set('Offline');
    });
  }

  start(): void {
    this.stopped = false;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    this.close();
    this.transport.set('Offline');
  }

  private close(): void {
    this.socket?.close();
    this.source?.close();

    if (this.timer !== null) {
      window.clearInterval(this.timer);
    }

    this.socket = null;
    this.source = null;
    this.timer = null;
  }

  private connect(): void {
    if (this.stopped || !navigator.onLine) return;

    this.close();
    this.transport.set('Reconnecting');

    const token = this.auth.token();
    if (!token) return;

    if (this.failures < 3) {
      try {
        this.socket = new WebSocket(
          `ws://localhost:4000/stream?access_token=${encodeURIComponent(token)}`
        );

        const ws = this.socket;

        const timeout = window.setTimeout(() => {
          if (ws.readyState !== WebSocket.OPEN) {
            ws.close();
            this.failed();
          }
        }, 5000);

        ws.onopen = () => {
          window.clearTimeout(timeout);
          this.failures = 0;
          this.transport.set('Live (WebSocket)');
        };

        ws.onmessage = (event: MessageEvent) => {
          this.receive(event.data);
        };

        ws.onerror = () => ws.close();

        ws.onclose = () => {
          if (
            !this.stopped &&
            this.transport() === 'Live (WebSocket)'
          ) {
            this.failed();
          }
        };

        return;
      } catch {
        this.failed();
      }
    }

    if (this.failures < 6) {
      this.source = new EventSource(
        `http://localhost:4000/stream/sse?access_token=${encodeURIComponent(token)}`
      );

      this.source.onopen = () => {
        this.transport.set('Live (SSE)');
      };

      this.source.addEventListener('metric', (event: MessageEvent) => {
        this.receive(event.data);
      });

      this.source.onerror = () => {
        this.source?.close();
        this.failures = 6;
        this.poll();
      };

      return;
    }

    this.poll();
  }

  private failed(): void {
    this.failures++;
    this.close();

    if (this.failures >= 3) {
      this.failures = 3;
    }

    window.setTimeout(() => {
      this.connect();
    }, Math.min(30000, 1000 * 2 ** this.failures + Math.random() * 500));
  }

  private poll(): void {
    if (this.stopped) return;

    this.transport.set('Polling');

    const pollOnce = () => {
      fetch('http://localhost:4000/metrics/snapshot', {
        headers: {
          Authorization: `Bearer ${this.auth.token() || ''}`
        }
      })
        .then(response => {
          if (!response.ok) {
            throw new Error('Snapshot failed');
          }

          return response.json();
        })
        .then(data => {
          for (const event of data.metrics as MetricEvent[]) {
            this.accept(event);
          }
        })
        .catch(() => {
          this.transport.set('Offline');
        });
    };

    void pollOnce();

    this.timer = window.setInterval(() => {
      void pollOnce();
    }, 2000);

    window.setInterval(() => {
      if (!this.stopped && this.transport() === 'Polling') {
        this.connect();
      }
    }, 30000);
  }

  private receive(raw: string): void {
    try {
      // Parse the incoming WebSocket or SSE message.
      const event: unknown = JSON.parse(raw);

      if (
        typeof event !== 'object' ||
        event === null ||
        !('type' in event)
      ) {
        throw new Error('Invalid event');
      }

      const e = event as Record<string, unknown>;

      // Ignore heartbeat messages.
      if (e['type'] === 'ping') {
        return;
      }

      // Validate metric messages.
      if (
        e['type'] !== 'metric' ||
        typeof e['serviceId'] !== 'string' ||
        typeof e['offset'] !== 'number' ||
        !Number.isFinite(e['offset']) ||
        typeof e['seq'] !== 'number' ||
        !Number.isFinite(e['seq'])
      ) {
        throw new Error('Bad event');
      }

      this.accept(e as unknown as MetricEvent);
    } catch {
      this.malformed.update(count => count + 1);
    }
  }

  private accept(event: MetricEvent): void {
    const previous = this.seq.get(event.serviceId) || 0;

    if (event.seq <= previous) {
      this.duplicates.update(count => count + 1);
      return;
    }

    if (event.offset <= this.offset && this.offset !== 0) {
      this.duplicates.update(count => count + 1);
      return;
    }

    this.seq.set(event.serviceId, event.seq);
    this.offset = Math.max(this.offset, event.offset);

    this.lastEvent.set(Date.now());
    this.events.next(event);
  }
}
