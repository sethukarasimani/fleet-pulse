import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';
let refreshInFlight: Promise<string> | null = null;
export const authInterceptor: HttpInterceptorFn = (req, next) => {
    const auth = inject(AuthService); if (req.url.includes('/auth/')) return next(req);
    const token = auth.token();
    const withToken = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
    return next(withToken).pipe(catchError(err => {
        if (err.status !== 401 || !token) return throwError(() => err);
        if (!refreshInFlight)
            refreshInFlight = new Promise<string>((resolve, reject) => auth.refresh().subscribe({
                next: x => resolve(x.accessToken),
                error: e => reject(e)
            })).finally(() => { refreshInFlight = null; });
        return from(refreshInFlight).pipe(switchMap(newToken => next(req.clone({ setHeaders: { Authorization: `Bearer ${newToken}` } }))),
            catchError(e => { auth.logout(); return throwError(() => e); }));
    }));
};
