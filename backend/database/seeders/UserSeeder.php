<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class UserSeeder extends Seeder
{
    /**
     * The same five demo accounts the frontend mock uses, with the same
     * password. Demo credentials only — never use these in production.
     */
    public function run(): void
    {
        $password = Hash::make('Waffer@123');

        User::create([
            'full_name' => 'أحمد المالك',
            'email' => 'owner@waffer.test',
            'password' => $password,
            'role' => UserRole::Owner,
            'branch_id' => null,
        ]);
        User::create([
            'full_name' => 'منى مدير النظام',
            'email' => 'admin@waffer.test',
            'password' => $password,
            'role' => UserRole::Admin,
            'branch_id' => null,
        ]);
        User::create([
            'full_name' => 'خالد مدير الفرع',
            'email' => 'manager@waffer.test',
            'password' => $password,
            'role' => UserRole::BranchManager,
            'branch_id' => 'br-tanta',
        ]);
        User::create([
            'full_name' => 'سارة أمين المخزن',
            'email' => 'keeper@waffer.test',
            'password' => $password,
            'role' => UserRole::StoreKeeper,
            'branch_id' => 'br-tanta',
        ]);
        User::create([
            'full_name' => 'يوسف المطبخ',
            'email' => 'kitchen@waffer.test',
            'password' => $password,
            'role' => UserRole::KitchenStaff,
            'branch_id' => 'br-tanta',
        ]);
    }
}
