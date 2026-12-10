<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Reports\ReportRequest;
use App\Services\BranchScope;
use App\Services\ReportService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

class ReportController extends Controller
{
    public function __construct(
        private readonly ReportService $reports,
        private readonly BranchScope $branches,
    ) {}

    public function inventory(ReportRequest $request): JsonResponse|Response
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));

        return $this->respond(
            $this->reports->inventoryReport($request->user(), $branchId),
            $request->validated('format', 'json'),
        );
    }

    public function waste(ReportRequest $request): JsonResponse|Response
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));
        $period = $this->reports->period($request->query('from'), $request->query('to'));

        return $this->respond(
            $this->reports->wasteReport($branchId, $period['from'], $period['to']),
            $request->validated('format', 'json'),
        );
    }

    public function expiry(ReportRequest $request): JsonResponse|Response
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));

        return $this->respond(
            $this->reports->expiryReport($branchId, (int) $request->query('days', 14)),
            $request->validated('format', 'json'),
        );
    }

    public function variance(ReportRequest $request): JsonResponse|Response
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));
        $period = $this->reports->period($request->query('from'), $request->query('to'));

        return $this->respond(
            $this->reports->varianceReport($branchId, $period['from'], $period['to']),
            $request->validated('format', 'json'),
        );
    }

    public function dishCost(ReportRequest $request): JsonResponse|Response
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));

        return $this->respond(
            $this->reports->dishCostReport($request->user(), $branchId),
            $request->validated('format', 'json'),
        );
    }

    public function suppliers(ReportRequest $request): JsonResponse|Response
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));
        $period = $this->reports->period($request->query('from'), $request->query('to'));

        return $this->respond(
            $this->reports->suppliersReport($branchId, $period['from'], $period['to']),
            $request->validated('format', 'json'),
        );
    }

    public function branches(ReportRequest $request): JsonResponse|Response
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));
        $period = $this->reports->period($request->query('from'), $request->query('to'));

        return $this->respond(
            $this->reports->branchesReport($branchId, $period['from'], $period['to']),
            $request->validated('format', 'json'),
        );
    }

    /**
     * One export pattern for every report: `?format=json` (default),
     * `?format=csv` (download) or `?format=pdf` (download).
     */
    private function respond(array $report, string $format): JsonResponse|Response
    {
        $filename = Str::slug($report['title']).'-'.now()->format('Y-m-d');

        if ($format === 'csv') {
            return response($this->reports->toCsv($report), Response::HTTP_OK, [
                'Content-Type' => 'text/csv; charset=UTF-8',
                'Content-Disposition' => "attachment; filename=\"{$filename}.csv\"",
            ]);
        }

        if ($format === 'pdf') {
            return Pdf::loadView('reports.table', ['report' => $report])
                ->download("{$filename}.pdf");
        }

        return response()->json(['report' => $report]);
    }
}
