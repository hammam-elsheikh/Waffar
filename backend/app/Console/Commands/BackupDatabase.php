<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Process;
use RuntimeException;

/**
 * Nightly backup (Phase 5): a database dump plus a tarball of the uploads
 * disk, both timestamped under storage/backups/. `--prune` keeps the
 * newest 7 backup sets and deletes the rest.
 *
 * MySQL dumps run through mysqldump with the credentials in a temporary
 * defaults file (0600, deleted afterwards) — credentials never appear on
 * a command line or in output. SQLite databases are copied as files.
 * Restore: `mysql -u <user> -p <db> < waffar-<stamp>.sql`.
 */
class BackupDatabase extends Command
{
    protected $signature = 'waffar:backup {--prune : Delete backup sets older than the newest 7}';

    protected $description = 'Back up the database and the uploads disk into storage/backups/';

    public const KEEP_SETS = 7;

    public function handle(): int
    {
        $dir = storage_path('backups');

        if (! is_dir($dir)) {
            mkdir($dir, 0755, true);
        }

        $stamp = now()->format('Ymd-His');
        $prefix = "waffar-{$stamp}";

        try {
            $dump = $this->dumpDatabase($dir, $prefix);
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $tarball = "{$dir}/{$prefix}-uploads.tar.gz";
        $tar = Process::run(['tar', '-czf', $tarball, '-C', storage_path('app'), '.']);

        if (! $tar->successful()) {
            @unlink($dump);
            $this->error('tar failed: '.$tar->errorOutput());

            return self::FAILURE;
        }

        $this->info("Database: {$dump} (".$this->humanSize(filesize($dump)).')');
        $this->info("Uploads: {$tarball} (".$this->humanSize(filesize($tarball)).')');

        if ($this->option('prune')) {
            foreach (self::pruneSets(scandir($dir) ?: [], self::KEEP_SETS) as $file) {
                @unlink("{$dir}/{$file}");
                $this->info("Pruned old backup: {$file}");
            }
        }

        return self::SUCCESS;
    }

    /**
     * Dump the configured database into storage/backups/. Returns the path.
     *
     * @throws RuntimeException when the driver is unsupported or the dump fails
     */
    public function dumpDatabase(string $dir, string $prefix): string
    {
        $connection = config('database.default');
        $config = config("database.connections.{$connection}");

        if (($config['driver'] ?? null) === 'mysql') {
            return $this->dumpMysql($config, "{$dir}/{$prefix}.sql");
        }

        if (($config['driver'] ?? null) === 'sqlite') {
            return $this->dumpSqlite($config, "{$dir}/{$prefix}.sqlite");
        }

        throw new RuntimeException("Backup does not support the '{$connection}' database driver.");
    }

    private function dumpMysql(array $config, string $path): string
    {
        $defaults = "[mysqldump]\nuser={$config['username']}\npassword={$config['password']}\nhost={$config['host']}\nport={$config['port']}\n";
        $tmp = tempnam(sys_get_temp_dir(), 'waffar-mysql');
        file_put_contents($tmp, $defaults);
        chmod($tmp, 0600);

        try {
            $result = Process::run([
                'mysqldump',
                "--defaults-extra-file={$tmp}",
                '--single-transaction',
                '--routines',
                '--events',
                $config['database'],
            ]);
        } finally {
            @unlink($tmp);
        }

        if (! $result->successful()) {
            @unlink($path);
            throw new RuntimeException('mysqldump failed: '.trim($result->errorOutput()));
        }

        file_put_contents($path, $result->output());

        return $path;
    }

    private function dumpSqlite(array $config, string $path): string
    {
        $source = (string) ($config['database'] ?? '');

        if ($source === '' || $source === ':memory:') {
            throw new RuntimeException('Cannot back up an in-memory SQLite database.');
        }

        if (! is_file($source) || ! copy($source, $path)) {
            throw new RuntimeException("Could not copy the SQLite database at {$source}.");
        }

        return $path;
    }

    /**
     * Pure prune math (unit-tested): given the basenames in the backup dir,
     * return the files belonging to sets older than the newest $keep sets.
     * A set is every file sharing a `waffar-<stamp>` prefix.
     *
     * @param  list<string>  $files
     * @return list<string>
     */
    public static function pruneSets(array $files, int $keep = self::KEEP_SETS): array
    {
        $sets = [];

        foreach ($files as $file) {
            if (preg_match('/^(waffar-\d{8}-\d{6})(?:\.sql|\.sqlite|-uploads\.tar\.gz)$/', $file, $m)) {
                $sets[$m[1]][] = $file;
            }
        }

        krsort($sets);
        $stale = array_slice($sets, $keep);

        return array_merge(...array_values($stale));
    }

    private function humanSize(int $bytes): string
    {
        return $bytes >= 1024 * 1024
            ? round($bytes / 1024 / 1024, 2).' MB'
            : round($bytes / 1024, 1).' KB';
    }
}
