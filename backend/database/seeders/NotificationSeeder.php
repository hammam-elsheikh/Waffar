<?php

namespace Database\Seeders;

use App\Enums\NotificationType;
use App\Enums\UserRole;
use App\Models\Notification;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

class NotificationSeeder extends Seeder
{
    /**
     * The same 6 notifications the frontend mock bell shows (type,
     * title, body, link, branch, age). `audience` is role-aware: review
     * and count notices go to owner + branch managers only; the rest to
     * owner + managers + keepers. Kitchen staff see none of the seeded
     * ones — their bodies carry prices (spec §3.2).
     */
    public function run(): void
    {
        $managers = [UserRole::Owner->value, UserRole::BranchManager->value];
        $staff = [...$managers, UserRole::StoreKeeper->value];

        $rows = [
            [
                NotificationType::Expiry, 'دفعة دجاج صدور هتنتهي خلال يومين',
                'فرع طنطا — 12 كجم بسعر 180 ج/كجم.', '/dashboard/manager', 'br-tanta', $staff, 0, 2,
            ],
            [
                NotificationType::WasteReview, 'هدر جسيم محتاج مراجعة',
                '5 كجم لحم بقري تالف بقيمة 1,600 ج — مستني اعتمادك أو رفضك.', '/dashboard/manager', 'br-tanta', $managers, 0, 5,
            ],
            [
                NotificationType::Count, 'جرد SC-88 مستني اعتمادك',
                'فرع طنطا — 5 أصناف، الفرق الكلي ‎-3.2 كجم.', '/dashboard/manager', 'br-tanta', $managers, 0, 6,
            ],
            [
                NotificationType::LowStock, 'اللبن تحت الحد الأدنى',
                'فرع طنطا — المتاح 8 لتر والحد الأدنى 10 لتر.', '/dashboard/keeper', 'br-tanta', $staff, 0, 8,
            ],
            [
                NotificationType::Receipt, 'طلب الشراء PO-1041 متوقع وصوله بكرة',
                'شركة النيل للتوريدات — دجاج ولحم بقري.', '/dashboard/keeper', 'br-tanta', $staff, 1, 1,
            ],
            [
                NotificationType::Expiry, 'دفعة لبن هتنتهي خلال ٣ أيام',
                'فرع طنطا — 8 لتر بسعر 30 ج/لتر.', '/dashboard/keeper', 'br-tanta', $staff, 1, 4,
            ],
        ];

        foreach ($rows as [$type, $title, $body, $link, $branchId, $audience, $days, $hours]) {
            $at = Carbon::now()->subDays($days)->subHours($hours);

            // created_at/updated_at are not fillable — set them after create.
            Notification::create([
                'branch_id' => $branchId,
                'type' => $type,
                'title' => $title,
                'body' => $body,
                'link' => $link,
                'audience' => $audience,
            ])->forceFill(['created_at' => $at, 'updated_at' => $at])->save();
        }
    }
}
