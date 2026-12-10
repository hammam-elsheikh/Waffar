<?php

namespace Tests\Feature\Admin;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Backup command tests. Deliberately NOT using RefreshDatabase: the
 * command is exercised against a throwaway file-based SQLite database,
 * and RefreshDatabase's static migrated-state does not mix with a
 * connection whose database file changes mid-process.
 */
class BackupCommandTest extends TestCase
{
    private string $dbPath;

    /** @var list<string> */
    private array $backupDirBefore = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->dbPath = sys_get_temp_dir().'/waffar-backup-test.sqlite';
        @unlink($this->dbPath);
        $this->backupDirBefore = $this->backupFiles();
    }

    protected function tearDown(): void
    {
        foreach (array_diff($this->backupFiles(), $this->backupDirBefore) as $file) {
            @unlink(storage_path("backups/{$file}"));
        }
        @unlink($this->dbPath);
        DB::purge('sqlite');
        parent::tearDown();
    }

    /** @return list<string> */
    private function backupFiles(): array
    {
        $dir = storage_path('backups');

        return is_dir($dir) ? array_values(array_diff(scandir($dir), ['.', '..'])) : [];
    }

    /** Point the sqlite connection at a fresh file and migrate it. */
    private function migrateToTempFile(): void
    {
        config(['database.connections.sqlite.database' => $this->dbPath]);
        DB::purge('sqlite');
        Artisan::call('migrate:fresh', ['--database' => 'sqlite', '--force' => true]);
    }

    public function test_backup_creates_a_restorable_database_copy_and_an_uploads_tarball(): void
    {
        $this->migrateToTempFile();

        $this->artisan('waffar:backup')->assertExitCode(0);

        $new = array_diff($this->backupFiles(), $this->backupDirBefore);
        $this->assertCount(2, $new);

        $dump = collect($new)->first(fn ($f) => str_ends_with($f, '.sqlite'));
        $tarball = collect($new)->first(fn ($f) => str_ends_with($f, '-uploads.tar.gz'));
        $this->assertNotNull($dump);
        $this->assertNotNull($tarball);
        $this->assertFileExists(storage_path("backups/{$tarball}"));

        // The copy restores: same tables as the source database.
        $source = new \PDO('sqlite:'.$this->dbPath);
        $sourceTables = $source->query("SELECT count(*) FROM sqlite_master WHERE type = 'table'")->fetchColumn();
        $copy = new \PDO('sqlite:'.storage_path("backups/{$dump}"));
        $copiedTables = $copy->query("SELECT count(*) FROM sqlite_master WHERE type = 'table'")->fetchColumn();

        $this->assertSame((int) $sourceTables, (int) $copiedTables);
        $this->assertGreaterThan(20, (int) $copiedTables);
    }

    public function test_backup_refuses_an_in_memory_database(): void
    {
        // Default test config is sqlite :memory: — there is no file to copy.
        $this->artisan('waffar:backup')->assertExitCode(1);
        $this->assertSame([], array_diff($this->backupFiles(), $this->backupDirBefore));
    }

    public function test_prune_keeps_the_newest_seven_sets(): void
    {
        $this->migrateToTempFile();
        $dir = storage_path('backups');
        @mkdir($dir, 0755, true);

        // Nine stale sets (one file each; the 10th set is the live backup).
        for ($day = 1; $day <= 9; $day++) {
            touch("{$dir}/waffar-202601".sprintf('%02d', $day).'-000000.sql');
        }

        $this->artisan('waffar:backup --prune')->assertExitCode(0);

        $remaining = $this->backupFiles();
        $sets = array_unique(array_map(
            fn ($f) => substr($f, 0, 20),
            array_filter($remaining, fn ($f) => str_starts_with($f, 'waffar-')),
        ));
        $this->assertCount(7, $sets);
        $this->assertFileDoesNotExist("{$dir}/waffar-20260101-000000.sql");
        $this->assertFileDoesNotExist("{$dir}/waffar-20260102-000000.sql");
        $this->assertFileDoesNotExist("{$dir}/waffar-20260103-000000.sql");
        $this->assertFileExists("{$dir}/waffar-20260109-000000.sql");
    }
}
