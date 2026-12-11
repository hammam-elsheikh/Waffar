<?php

use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Makes the API routes use the Sanctum session cookie (and enforce
        // the CSRF token) for requests coming from the SPA origin.
        $middleware->api(prepend: [
            EnsureFrontendRequestsAreStateful::class,
        ]);

        // API-only backend: there is no HTML login page to redirect guests
        // to. Without this, Laravel builds the guest redirect with
        // route('login') for non-JSON requests — no such route exists, so
        // unauthenticated browser-like requests 500 instead of reaching
        // the Arabic 401 handler below.
        $middleware->redirectGuestsTo(fn (Request $request) => null);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // The frontend shows these messages as-is, so they are in Arabic.
        $exceptions->render(function (AuthenticationException $e, Request $request) {
            if ($request->is('api/*')) {
                return response()->json(['message' => 'جلستك انتهت. سجّل دخولك تاني.'], 401);
            }
        });
        $exceptions->render(function (AuthorizationException $e, Request $request) {
            if ($request->is('api/*')) {
                return response()->json(['message' => 'معندكش صلاحية للعملية دي.'], 403);
            }
        });
    })
    ->booting(function (): void {
        // Brute-force protection on login / register / forgot / reset.
        // Relaxed in tests so the suite never trips on its own requests.
        RateLimiter::for('auth', function (Request $request) {
            $maxAttempts = app()->environment('testing') ? 1000 : 10;

            return Limit::perMinute($maxAttempts)->by($request->ip());
        });

        // General API limit: 120 requests/minute per authenticated user
        // (by IP for the rare unauthenticated call that reaches it).
        // Relaxed in tests for the same reason as above.
        RateLimiter::for('api', function (Request $request) {
            $maxAttempts = app()->environment('testing') ? 10000 : 120;

            return Limit::perMinute($maxAttempts)->by($request->user()?->id ?? $request->ip());
        });
    })
    ->create();
