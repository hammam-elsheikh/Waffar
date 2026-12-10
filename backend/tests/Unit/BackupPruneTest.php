<?php

namespace Tests\Unit;

use App\Console\Commands\BackupDatabase;
use PHPUnit\Framework\TestCase;

class BackupPruneTest extends TestCase
{
    public function test_prune_keeps_the_newest_seven_sets_and_ignores_other_files(): void
    {
        $files = ['README.md', 'notes.txt'];

        for ($day = 1; $day <= 9; $day++) {
            $stamp = 'waffar-202601'.sprintf('%02d', $day).'-000000';
            $files[] = "{$stamp}.sql";
            $files[] = "{$stamp}-uploads.tar.gz";
        }

        $deleted = BackupDatabase::pruneSets($files, 7);

        // Two oldest sets (4 files) are deleted; the 7 newest sets stay.
        $this->assertCount(4, $deleted);
        $this->assertContains('waffar-20260101-000000.sql', $deleted);
        $this->assertContains('waffar-20260102-000000-uploads.tar.gz', $deleted);
        $this->assertNotContains('waffar-20260103-000000.sql', $deleted);
        $this->assertNotContains('README.md', $deleted);
    }

    public function test_prune_with_fewer_sets_than_the_limit_deletes_nothing(): void
    {
        $files = ['waffar-20260101-000000.sql', 'waffar-20260102-000000.sql'];

        $this->assertSame([], BackupDatabase::pruneSets($files, 7));
        $this->assertSame([], BackupDatabase::pruneSets([], 7));
    }

    public function test_prune_groups_sql_and_tarball_of_one_set_together(): void
    {
        $files = [
            'waffar-20260101-000000.sql',
            'waffar-20260101-000000-uploads.tar.gz',
            'waffar-20260102-000000.sql',
            'waffar-20260102-000000-uploads.tar.gz',
        ];

        $this->assertSame(
            ['waffar-20260101-000000.sql', 'waffar-20260101-000000-uploads.tar.gz'],
            BackupDatabase::pruneSets($files, 1),
        );
    }
}
