
import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  signal
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from './auth.service';
import { StreamService } from './stream.service';
import { MetricEvent, Service } from './models';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="shell">

      <header class="topbar">
        <a class="brand" routerLink="/">◈ FLEET PULSE</a>

        <span class="connection">
          <i
            [class.good]="stream.transport().startsWith('Live')"
            [class.warn]="stream.transport() === 'Polling'"
          ></i>
          {{ stream.transport() }}
        </span>

        <span class="muted small">{{ lastText() }}</span>

        <span class="spacer"></span>

        <span class="user">
          {{ auth.user()?.email }} · {{ auth.user()?.role }}
        </span>

        @if (auth.user()?.role === 'operator') {
          <a routerLink="/rules" class="nav-link">Alert rules</a>
        }

        <button class="ghost" (click)="logout()">Sign out</button>
      </header>

      <main class="content">

        <div class="page-heading">
          <div>
            <p class="eyebrow">OVERVIEW / PRODUCTION</p>
            <h1>Service fleet</h1>
            <p class="muted">
              Live health across your microservice environment.
            </p>
          </div>

          <div class="live-pill">● LIVE MONITORING</div>
        </div>

        <section class="stats">

          <article class="stat card">
            <span>Total services</span>
            <strong>{{ services().length }}</strong>
            <small>Registered services</small>
          </article>

          <article class="stat card">
            <span>Healthy</span>
            <strong class="green">{{ count('healthy') }}</strong>
            <small>Operating normally</small>
          </article>

          <article class="stat card">
            <span>Degraded</span>
            <strong class="amber">{{ count('degraded') }}</strong>
            <small>Needs attention</small>
          </article>

          <article class="stat card">
            <span>Down</span>
            <strong class="red">{{ count('down') }}</strong>
            <small>Service unavailable</small>
          </article>

        </section>

        <section class="card table-card">

          <div class="table-head">

            <div>
              <h2>All services</h2>
              <p class="muted small">
                Showing {{ filtered().length }} of {{ services().length }} services
              </p>
            </div>

            <div class="filters">

              <input
                aria-label="Search services"
                placeholder="Search name, team or ID…"
                [ngModel]="search()"
                (ngModelChange)="search.set($event); syncUrl()"
              />

              <select
                aria-label="Filter status"
                [ngModel]="status()"
                (ngModelChange)="status.set($event); syncUrl()"
              >
                <option value="all">All statuses</option>
                <option value="healthy">Healthy</option>
                <option value="degraded">Degraded</option>
                <option value="down">Down</option>
              </select>

              <select
                aria-label="Sort by"
                [ngModel]="sort()"
                (ngModelChange)="sort.set($event); syncUrl()"
              >
                <option value="name">Name</option>
                <option value="p95">Latency</option>
                <option value="errRate">Error rate</option>
                <option value="rps">Requests/sec</option>
              </select>

            </div>
          </div>

          <div class="table-scroll">

            <table>
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Team</th>
                  <th>Status</th>
                  <th>p95 latency</th>
                  <th>Error rate</th>
                  <th>Requests/sec</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                @for (s of pageRows(); track s.id) {
                  <tr>

                    <td>
                      <b>{{ s.name }}</b>
                      <small>{{ s.id }}</small>
                    </td>

                    <td>{{ s.team }}</td>

                    <td>
                      <span
                        class="status"
                        [class.healthy]="s.status === 'healthy'"
                        [class.degraded]="s.status === 'degraded'"
                        [class.down]="s.status === 'down'"
                      >
                        {{ s.status }}
                      </span>
                    </td>

                    <td>{{ metrics.get(s.id)?.p95 ?? '—' }} ms</td>
                    <td>{{ metrics.get(s.id)?.errRate ?? '—' }}%</td>
                    <td>{{ metrics.get(s.id)?.rps ?? '—' }}</td>

                    <td>
                      <a [routerLink]="['/services', s.id]">
                        Details →
                      </a>
                    </td>

                  </tr>
                } @empty {
                  <tr>
                    <td colspan="7">No services found.</td>
                  </tr>
                }
              </tbody>
            </table>

          </div>

          <div class="pagination">

            <span class="muted small">
              Page {{ page() }} · {{ filtered().length }} results
            </span>

            <button
              class="ghost"
              [disabled]="page() === 1"
              (click)="previousPage()"
            >
              Previous
            </button>

            <button
              class="ghost"
              [disabled]="page() * 50 >= filtered().length"
              (click)="nextPage()"
            >
              Next
            </button>

          </div>

        </section>

        <p class="footnote">
          Stream diagnostics:
          {{ stream.malformed() }} malformed ·
          {{ stream.duplicates() }} duplicate events
        </p>

      </main>
    </div>
  `
})
export class DashboardComponent implements OnInit, OnDestroy {

  services = signal<Service[]>([]);

  metrics = new Map<string, MetricEvent>();

  search = signal('');
  status = signal('all');
  sort = signal('name');
  page = signal(1);

  lastText = signal('Waiting for first event');

  private sub?: { unsubscribe(): void };
  private lastEventTimer: number | null = null;

  filtered = computed(() => {

    const searchText = this.search().toLowerCase();
    const selectedStatus = this.status();
    const selectedSort = this.sort();

    return this.services()
      .filter(service =>
        (selectedStatus === 'all' ||
          service.status === selectedStatus) &&
        `${service.name} ${service.team} ${service.id}`
          .toLowerCase()
          .includes(searchText)
      )
      .sort((a, b) => {

        if (selectedSort === 'name') {
          return a.name.localeCompare(b.name);
        }

        const key = selectedSort as 'p95' | 'errRate' | 'rps';

        const aValue = this.metrics.get(a.id)?.[key] ?? 0;
        const bValue = this.metrics.get(b.id)?.[key] ?? 0;

        return bValue - aValue;
      });
  });

  pageRows = computed(() => {
    const currentPage = this.page();

    return this.filtered().slice(
      (currentPage - 1) * 50,
      currentPage * 50
    );
  });

  constructor(
    private http: HttpClient,
    public auth: AuthService,
    public stream: StreamService,
    private router: Router
  ) {

    const params = new URLSearchParams(location.search);

    this.search.set(params.get('q') || '');
    this.status.set(params.get('status') || 'all');
    this.sort.set(params.get('sort') || 'name');
  }

  ngOnInit(): void {

    this.http
      .get<Service[]>('http://localhost:4000/services')
      .subscribe({
        next: data => this.services.set(data),
        error: error => console.error('Services loading failed:', error)
      });

    this.http
      .get<{ metrics: MetricEvent[] }>(
        'http://localhost:4000/metrics/snapshot'
      )
      .subscribe({
        next: data => {
          data.metrics.forEach(event => this.apply(event));
        },
        error: error => console.error('Metrics loading failed:', error)
      });

    this.sub = this.stream.events.subscribe(event => {
      this.apply(event);
    });

    this.stream.start();

    this.lastEventTimer = window.setInterval(() => {

      const timestamp = this.stream.lastEvent();

      this.lastText.set(
        timestamp
          ? `Last event ${Math.round((Date.now() - timestamp) / 1000)}s ago`
          : 'Waiting for first event'
      );

    }, 1000);
  }

  ngOnDestroy(): void {

    this.sub?.unsubscribe();

    this.stream.stop();

    if (this.lastEventTimer !== null) {
      window.clearInterval(this.lastEventTimer);
    }
  }

  apply(event: MetricEvent): void {

    this.metrics.set(event.serviceId, event);

    this.services.update(list =>
      list.map(service =>
        service.id === event.serviceId
          ? { ...service, status: event.status }
          : service
      )
    );
  }

  count(status: string): number {

    return this.services().filter(
      service => service.status === status
    ).length;
  }

  syncUrl(): void {

    this.page.set(1);

    const params = new URLSearchParams();

    if (this.search()) {
      params.set('q', this.search());
    }

    if (this.status() !== 'all') {
      params.set('status', this.status());
    }

    if (this.sort() !== 'name') {
      params.set('sort', this.sort());
    }

    history.replaceState(
      {},
      '',
      location.pathname +
        (params.size ? '?' + params.toString() : '')
    );
  }

  previousPage(): void {
    this.page.update(current => Math.max(1, current - 1));
  }

  nextPage(): void {
    this.page.update(current =>
      current * 50 < this.filtered().length
        ? current + 1
        : current
    );
  }

  logout(): void {

    this.auth.logout();
    this.stream.stop();

    void this.router.navigateByUrl('/login');
  }
}
