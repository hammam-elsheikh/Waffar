<?php

namespace Tests\Unit;

use App\Models\WasteRecord;
use PHPUnit\Framework\TestCase;

class WasteApprovalTest extends TestCase
{
    /** Gross waste at or below 500 EGP auto-approves; above it needs review. */
    public function test_waste_at_or_below_the_limit_does_not_need_review(): void
    {
        $this->assertSame(500.00, WasteRecord::AUTO_APPROVE_LIMIT);
        $this->assertFalse((new WasteRecord(['gross_value' => 500.00]))->requiresReview());
        $this->assertFalse((new WasteRecord(['gross_value' => 360.00]))->requiresReview());
        $this->assertFalse((new WasteRecord(['gross_value' => 0.00]))->requiresReview());
    }

    public function test_waste_above_the_limit_needs_review(): void
    {
        $this->assertTrue((new WasteRecord(['gross_value' => 500.01]))->requiresReview());
        $this->assertTrue((new WasteRecord(['gross_value' => 1600.00]))->requiresReview());
    }
}
