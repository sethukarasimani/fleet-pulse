import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { AuthResponse, User } from './models';
const API = 'http://localhost:4000';
@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user = signal<User | null>(null);
  private accessToken: string | null = null; private refreshToken: string | null = null;
  constructor(private http: HttpClient) { }
  token(): string | null { return this.accessToken; }
  login(email: string, password: string): Observable<AuthResponse> {
    return this.http.post<AuthResponse>
      (`${API}/auth/login`, { email, password }).pipe(tap(x => this.accept(x)));
  }
  refresh(): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${API}/auth/refresh`,
      { refreshToken: this.refreshToken }).pipe(tap(x => this.accept(x)));
  }
  accept(x: AuthResponse): void {
    this.accessToken = x.accessToken;
    this.refreshToken = x.refreshToken; this.user.set(x.user);
  }
  logout(): void { this.accessToken = null; this.refreshToken = null; this.user.set(null); }
}
