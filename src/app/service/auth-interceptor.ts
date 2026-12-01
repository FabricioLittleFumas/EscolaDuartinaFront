import { Injectable } from '@angular/core';
import {
  HttpInterceptor,
  HttpRequest,
  HttpHandler,
  HttpEvent,
  HttpErrorResponse
} from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, finalize, shareReplay, switchMap, tap } from 'rxjs/operators';

import { Router } from '@angular/router';
import { TokenService } from './token-service';
import { AuthService } from '../auth-service';

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  private refreshInFlight?: Observable<{ accessToken: string; refreshToken: string }>;

  constructor(
    private authService:  AuthService,
    private tokenService: TokenService,
    private router: Router
  ) {}

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    const publicAlunoRead = this.isPublicAlunoRead(req);
    const token = this.tokenService.accessToken;
    if (token && !req.url.includes('/autentica/')) {
      req = this.addToken(req, token);
    }

    return next.handle(req).pipe(
      catchError(error => {
        if (error instanceof HttpErrorResponse && error.status === 401) {
          if (publicAlunoRead) {
            return req.headers.has('Authorization')
              ? next.handle(req.clone({ headers: req.headers.delete('Authorization') }))
              : throwError(() => error);
          }

          if (req.url.includes('/autentica/refresh')) {
            this.tokenService.clearTokens();
            this.authService.notificarLogout();
            this.router.navigate(['/']);
            return throwError(() => error);
          }

          // Só renova uma sessão quando há refresh token disponível.
          if (!this.tokenService.accessToken || !this.tokenService.refreshToken) {
            this.tokenService.clearTokens();
            this.authService.notificarLogout();
            return throwError(() => error);
          }

          return this.handle401Error(req, next);
        }
        return throwError(() => error);
      })
    );
  }

  private isPublicAlunoRead(req: HttpRequest<unknown>): boolean {
    return req.method === 'GET' && /\/alunos(?:\/|$)/.test(req.url.split('?')[0]);
  }

  private handle401Error(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    if (!this.refreshInFlight) {
      this.tokenService.isRefreshingToken = true;
      const refresh = this.tokenService.refreshAccessToken().pipe(
        tap(tokens => {
          this.authService.notificarLogin();
        }),
        catchError(err => {
          this.tokenService.clearTokens();
          this.authService.notificarLogout();
          this.router.navigate(['/']);
          return throwError(() => err);
        }),
        finalize(() => {
          this.tokenService.isRefreshingToken = false;
          this.refreshInFlight = undefined;
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
      this.refreshInFlight = refresh;
    }

    return this.refreshInFlight.pipe(
      switchMap(tokens => next.handle(this.addToken(req, tokens.accessToken)))
    );
  }

  private addToken(req: HttpRequest<any>, token: string): HttpRequest<any> {
    return req.clone({
      setHeaders: { Authorization: `Bearer ${token}` }
    });
  }
}
