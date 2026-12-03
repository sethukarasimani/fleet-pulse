import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { StreamService } from './stream.service';
import { MetricEvent } from './models';
@Component({
    standalone: true,
    imports: [CommonModule, RouterLink],
    template: `<main class="content detail">
    <a routerLink="/" class="back">← Back to fleet</a>
    <p class="eyebrow">SERVICE / TELEMETRY</p>
    <h1>{{serviceId}}</h1>
    <p class="muted">15-minute metric history with live updates.</p>
    <div class="chart-grid">@for(metric of chartMetrics;track metric.key)
    {<article class="card chart-card"><div><span class="muted">{{metric.label}}</span><strong>{{latest()[metric.key]??'—'}}{{metric.unit}}</strong></div>
    <div class="sparkline"><svg viewBox="0 0 600 130" preserveAspectRatio="none"><polyline [attr.points]="points(metric.key)" fill="none" stroke="#54d6a0" stroke-width="3" vector-effect="non-scaling-stroke"/></svg></div>
    <small class="muted">Last {{values()[metric.key].length}} points · capped at 300</small></article>}</div></main>`
})
export class ServiceDetailComponent implements OnInit, OnDestroy {
    serviceId = '';
    values = signal<{ p95: number[]; errRate: number[]; rps: number[] }>
        ({ p95: [], errRate: [], rps: [] });
    latest = signal<{ p95: number | null; errRate: number | null; rps: number | null }>
        ({ p95: null, errRate: null, rps: null });
    chartMetrics = [{ key: 'p95' as const, label: 'p95 latency', unit: ' ms' },
    { key: 'errRate' as const, label: 'Error rate', unit: '%' },
    { key: 'rps' as const, label: 'Requests / second', unit: '' }];
    private sub?: { unsubscribe(): void };
    constructor(route: ActivatedRoute, http: HttpClient, private stream: StreamService) {
        this.serviceId = route.snapshot.paramMap.get('id') || '';
        http.get<{ points: MetricEvent[] }>(`http://localhost:4000/metrics/history?serviceId=${this.serviceId}&minutes=15`).subscribe({
            next: x => {
                const p = x.points.slice(-300);
                this.values.set({
                    p95: p.map(v => v.p95),
                    errRate: p.map(v => v.errRate), rps: p.map(v => v.rps)
                });
                if (p.length) this.latest.set({ p95: p.at(-1)!.p95, errRate: p.at(-1)!.errRate, rps: p.at(-1)!.rps });
            },
            error: () => console.error('History unavailable')
        });
    }
    ngOnInit() {
        this.sub = this.stream.events.subscribe(e => {
            if (e.serviceId !== this.serviceId) return;
            this.values.update(v => ({
                p95: [...v.p95, e.p95].slice(-300),
                errRate: [...v.errRate, e.errRate].slice(-300), rps: [...v.rps, e.rps].slice(-300)
            }));
            this.latest.set({ p95: e.p95, errRate: e.errRate, rps: e.rps });
        }); this.stream.start();
    }
    ngOnDestroy() { this.sub?.unsubscribe(); this.stream.stop(); }
    points(key: 'p95' | 'errRate' | 'rps') {
        const a = this.values()[key];
        if (!a.length) return ''; const max = Math.max(...a, 1),
            min = Math.min(...a, 0); return a.map((v, i) => `${i / Math.max(1, a.length - 1) * 600},
          ${120 - (v - min) / Math.max(1, max - min) * 110}`).join(' ');
    }
}
