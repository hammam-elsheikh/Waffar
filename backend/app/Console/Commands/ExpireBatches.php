<?php

namespace App\Console\Commands;

use App\Services\ExpiredBatchService;
use Illuminate\Console\Command;

/**
 * Daily expiry sweep: batches past their expiry date become automatic
 * waste (see ExpiredBatchService). Scheduled in routes/console.php; the
 * same sweep also runs lazily once a day on dashboard/inventory loads
 * for hosting without a scheduler.
 */
class ExpireBatches extends Command
{
    protected $signature = 'waffar:expire-batches';

    protected $description = 'Record expired batches as automatic waste and notify owner/managers';

    public function handle(ExpiredBatchService $expiry): int
    {
        $result = $expiry->run();

        $this->info("Expired {$result['batches']} batch(es), total waste value {$result['total_value']} EGP.");

        return self::SUCCESS;
    }
}
