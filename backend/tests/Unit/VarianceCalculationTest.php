<?php

namespace Tests\Unit;

use App\Models\VarianceSnapshot;
use PHPUnit\Framework\TestCase;

class VarianceCalculationTest extends TestCase
{
    public function test_exact_match_has_zero_variance(): void
    {
        $this->assertSame(
            ['difference' => 0.0, 'difference_pct' => 0.0, 'exceeds_tolerance' => false],
            VarianceSnapshot::calculate(100, 100),
        );
    }

    /** Exactly 3% is inside the tolerance — only past 3% flags. */
    public function test_variance_at_exactly_the_tolerance_does_not_exceed_it(): void
    {
        $this->assertSame(
            ['difference' => 3.0, 'difference_pct' => 3.0, 'exceeds_tolerance' => false],
            VarianceSnapshot::calculate(100, 103),
        );
        $this->assertSame(
            ['difference' => -3.0, 'difference_pct' => -3.0, 'exceeds_tolerance' => false],
            VarianceSnapshot::calculate(100, 97),
        );
    }

    public function test_variance_past_the_tolerance_exceeds_it(): void
    {
        $this->assertSame(
            ['difference' => 3.01, 'difference_pct' => 3.01, 'exceeds_tolerance' => true],
            VarianceSnapshot::calculate(100, 103.01),
        );
        $this->assertSame(
            ['difference' => -10.0, 'difference_pct' => -10.0, 'exceeds_tolerance' => true],
            VarianceSnapshot::calculate(100, 90),
        );
    }

    public function test_variance_against_zero_theoretical_stock(): void
    {
        $this->assertSame(
            ['difference' => 0.0, 'difference_pct' => null, 'exceeds_tolerance' => false],
            VarianceSnapshot::calculate(0, 0),
        );
        $this->assertSame(
            ['difference' => 5.0, 'difference_pct' => null, 'exceeds_tolerance' => true],
            VarianceSnapshot::calculate(0, 5),
        );
    }

    /** The seeded SC-87 chicken line: 30 counted against 30.5 theoretical. */
    public function test_seeded_count_line_math(): void
    {
        $this->assertSame(
            ['difference' => -0.5, 'difference_pct' => -1.64, 'exceeds_tolerance' => false],
            VarianceSnapshot::calculate(30.5, 30),
        );
    }
}
