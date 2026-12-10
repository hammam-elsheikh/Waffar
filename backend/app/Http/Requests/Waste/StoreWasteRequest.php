<?php

namespace App\Http\Requests\Waste;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Anyone authenticated may log waste — kitchen staff record it too, and
 * the unit cost is derived server-side from FEFO batches, so the request
 * never carries a price. The review gate (not this request) guards the
 * approve/reject actions.
 *
 * Two kinds of waste: a material (`type=material`, the default) or a dish
 * (`type=dish` with `menu_item_id` and a whole number of dishes). A dish
 * is priced from its ACTIVE recipe and deducted per recipe line.
 */
class StoreWasteRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['type' => $this->input('type', 'material')]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['required', 'string', 'exists:branches,id'],
            'type' => ['required', 'string', 'in:material,dish'],
            'ingredient_id' => ['required_if:type,material', 'prohibited_if:type,dish', 'string', 'exists:ingredients,id'],
            'menu_item_id' => ['required_if:type,dish', 'prohibited_if:type,material', 'string', 'exists:menu_items,id'],
            'reason_id' => ['required', 'string', 'exists:waste_reasons,id'],
            'qty' => ['required', 'numeric', 'min:0.001'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            // Dishes are whole: half a burger is not a waste record.
            if ($this->input('type') === 'dish') {
                $qty = (float) $this->input('qty', 0);
                if ($qty < 1 || floor($qty) !== $qty) {
                    $validator->errors()->add('qty', 'عدد الأطباق لازم يكون رقم صحيح أكبر من صفر.');
                }
            }
        });
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'branch_id.required' => 'اختار الفرع.',
            'branch_id.exists' => 'الفرع المختار غير صحيح.',
            'ingredient_id.required_if' => 'اختار الخامة.',
            'ingredient_id.exists' => 'الخامة المختارة غير صحيحة.',
            'ingredient_id.prohibited_if' => 'هدر الطبق مش محتاج خامة — اختار الطبق بس.',
            'menu_item_id.required_if' => 'اختار الطبق.',
            'menu_item_id.exists' => 'الطبق المختار غير صحيح.',
            'menu_item_id.prohibited_if' => 'هدر الخامة مش محتاج طبق — اختار الخامة بس.',
            'reason_id.required' => 'اختار سبب الهدر.',
            'reason_id.exists' => 'سبب الهدر المختار غير صحيح.',
            'qty.required' => 'اكتب الكمية.',
            'qty.min' => 'الكمية لازم تكون أكبر من صفر.',
        ];
    }
}
