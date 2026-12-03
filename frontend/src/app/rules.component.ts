import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Rule } from './models';
@Component({ standalone: true, imports: [CommonModule, ReactiveFormsModule], template: `<main class="content"><a href="/" class="back">← Back to fleet</a><p class="eyebrow">CONFIGURATION / ALERTING</p><h1>Alert rules</h1><p class="muted">Create browser-evaluated rules for your service fleet.</p><div class="rule-layout"><section class="card rule-form"><h2>{{editing?'Edit rule':'Create a rule'}}</h2><form [formGroup]="form" (ngSubmit)="save()"><label>Rule name<input formControlName="name" placeholder="High payment latency"></label>@if(nameTaken()){<small class="error">This rule name is already in use.</small>}<div formArrayName="conditions"><div class="condition" *ngFor="let c of conditions.controls;let i=index" [formGroupName]="i"><div class="condition-title">Condition {{i+1}} <button type="button" class="text-button" (click)="removeCondition(i)" [disabled]="conditions.length===1">Remove</button></div><label>Metric<select formControlName="metric"><option value="p95">p95 latency (ms)</option><option value="errRate">Error rate (%)</option><option value="rps">Requests/sec</option></select></label><div class="inline-fields"><label>Operator<select formControlName="operator"><option>></option><option>>=</option><option><</option><option><=</option></select></label><label>Threshold<input type="number" formControlName="threshold"></label><label>Duration (sec)<input type="number" min="0" formControlName="durationSec"></label></div></div></div><button type="button" class="secondary" (click)="addCondition()">+ Add condition</button><button [disabled]="form.invalid||nameTaken()||saving">{{saving?'Saving…':'Save rule'}}</button>@if(error){<p class="error">{{error}}</p>}</form></section><section class="card rules-list"><h2>Saved rules <span class="count">{{rules().length}}</span></h2>@for(rule of rules();track rule.id){<article class="rule-item"><div><b>{{rule.name}}</b><p class="muted small">{{rule.conditions.length}} condition(s)</p><small>{{rule.conditions[0].metric}} {{rule.conditions[0].operator}} {{rule.conditions[0].threshold}} · {{rule.conditions[0].durationSec}}s</small></div><div class="actions"><button class="ghost" (click)="edit(rule)">Edit</button><button class="ghost danger" (click)="remove(rule.id)">Delete</button></div></article>}@if(!rules().length){<p class="muted">No alert rules yet.</p>}</section></div></main>` })
export class RulesComponent implements OnInit {
    rules = signal<Rule[]>([]);
    editing: string | null = null;
    saving = false;
    error = '';
    taken = false; form;
    constructor(fb: FormBuilder, private http: HttpClient) {
        this.form = fb.group({
            name: ['', [Validators.required, Validators.minLength(3)]],
            conditions: fb.array([this.newCondition()])
        });
        this.form.controls.name.valueChanges.subscribe(name => {
            if (name)
                this.http.get<{ available: boolean }>(`http://localhost:4000/rules/check-name?name=${encodeURIComponent(name)}&excludeId=${this.editing || ''}`).subscribe(x => this.taken = !x.available);
        });
    }
    get conditions() { return this.form.controls.conditions as FormArray; }
    nameTaken() { return this.taken; }
    newCondition() {
        return new FormBuilder().group(
            {
                metric: ['p95', Validators.required],
                operator: ['>', Validators.required],
                threshold: [500, [Validators.required,
                Validators.min(0)]], durationSec: [30, [Validators.required, Validators.min(0)]]
            });
    } ngOnInit() { this.load(); } load() { this.http.get<Rule[]>('http://localhost:4000/rules').subscribe(x => this.rules.set(x)); }
    addCondition() { this.conditions.push(this.newCondition()); }
    removeCondition(i: number) { this.conditions.removeAt(i); }
    edit(r: Rule) {
        this.editing = r.id; this.form.patchValue({ name: r.name });
        this.conditions.clear();
        r.conditions.forEach(c => this.conditions.push(new FormBuilder().group({ metric: [c.metric], operator: [c.operator], threshold: [c.threshold], durationSec: [c.durationSec] }))); this.taken = false;
    }
    save() {
        if (this.form.invalid || this.taken) return; this.saving = true; this.error = '';
        const body = this.form.getRawValue();
        const req = this.editing ? this.http.put<Rule>(`http://localhost:4000/rules/${this.editing}`, body) : this.http.post<Rule>('http://localhost:4000/rules', body,
            { headers: { 'Idempotency-Key': crypto.randomUUID() } });
        req.subscribe({
            next: r => {
                this.rules.update(list => this.editing ? list.map(x => x.id === r.id ? r : x) : [r, ...list]);
                this.reset(); this.saving = false;
            }, error: e => { this.error = e.error?.error?.message || 'Could not save rule'; this.saving = false; this.load(); }
        });
    }
    remove(id: string) { this.http.delete(`http://localhost:4000/rules/${id}`).subscribe(() => this.rules.update(x => x.filter(r => r.id !== id))); }
    reset() { this.editing = null; this.taken = false; this.form.reset({ name: '', conditions: [] }); this.conditions.clear(); this.addCondition(); }
}
