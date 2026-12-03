import { Component } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
@Component({
    standalone: true, imports: [ReactiveFormsModule],
    template: `<main class="login-wrap">
    <form class="login card" [formGroup]="form" (ngSubmit)="submit()">
    <div class="brand-mark">FP</div>
    <p class="eyebrow">FLEET PULSE / OPERATIONS</p><h1>Welcome back</h1>
    <p class="muted">Sign in to monitor your services.</p>
    <label>Email address<input type="email" formControlName="email" placeholder="operator@pulse.dev">
    </label><label>Password<input type="password" formControlName="password" placeholder="••••••••">
    </label>@if(error){<p class="error">{{error}}</p>}<button [disabled]="form.invalid||loading">
    {{loading?'Signing in…':'Sign in'}}</button>
    <p class="hint">Demo: operator@pulse.dev or viewer@pulse.dev · pulse123</p></form></main>`})
export class LoginComponent {
        form; loading = false; error = '';
    constructor(fb: FormBuilder, private auth: AuthService, private router: Router) {
        this.form = fb.nonNullable.group(
            {
                email: ['operator@pulse.dev', [Validators.required, Validators.email]],
                password: ['pulse123', Validators.required]
            });
    }
    submit() {
        if (this.form.invalid) return;
        this.loading = true; this.error = '';
        this.auth.login(this.form.controls.email.value, this.form.controls.password.value).subscribe(
            {
                next: () => { this.loading = false; void this.router.navigateByUrl('/'); },
                error: e => { this.loading = false; this.error = e.error?.error?.message || 'Unable to sign in'; }
            });
    }
}
