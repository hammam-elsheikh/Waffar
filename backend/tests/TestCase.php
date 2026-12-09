<?php

namespace Tests;

use Illuminate\Foundation\Http\Middleware\VerifyCsrfToken;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // This API is only ever called from the SPA, so tests send the SPA
        // origin — that is what makes Sanctum start the session for API
        // requests (EnsureFrontendRequestsAreStateful).
        $this->withHeaders(['Origin' => 'http://localhost:5173']);

        // CSRF itself is verified against the real server (see the curl
        // check in the README); in tests it is disabled so the session
        // behaviour can be exercised without token ceremony.
        $this->withoutMiddleware(VerifyCsrfToken::class);
    }
}
