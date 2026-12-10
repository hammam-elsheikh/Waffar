<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Phase 5: nightly backup (database dump + uploads tarball), keeping the
// newest 7 sets. Runs on the server's scheduler, not in local dev —
// `php artisan schedule:work` or a cron entry for `schedule:run`.
Schedule::command('waffar:backup --prune')->dailyAt('02:00');
