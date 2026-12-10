<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Notifications\MarkNotificationsReadRequest;
use App\Http\Resources\NotificationResource;
use App\Services\BranchScope;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function __construct(
        private readonly NotificationService $notifications,
        private readonly BranchScope $branches,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));
        $list = $this->notifications->listFor($request->user(), $branchId);

        return response()->json([
            'notifications' => NotificationResource::collection($list),
            'notifications_count' => $list->count(),
            'unread_count' => $this->notifications->unreadCount($request->user(), $branchId),
        ]);
    }

    public function read(MarkNotificationsReadRequest $request): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));
        $marked = $this->notifications->markRead(
            $request->user(),
            $branchId,
            $request->validated('id'),
            $request->boolean('all'),
        );

        return response()->json([
            'marked_read' => $marked,
            'unread_count' => $this->notifications->unreadCount($request->user(), $branchId),
        ]);
    }
}
