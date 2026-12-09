<?php

namespace App\Services;

use App\Models\Invitation;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;

/**
 * Authentication business rules. HTTP concerns (validation, responses,
 * session cookies) live in the controllers; this service only decides
 * what happens and persists it.
 */
class AuthService
{
    public function __construct(
        private readonly AuditLogger $audit,
    ) {}

    public function register(array $data, Request $request): User
    {
        $user = User::create([
            'full_name' => $data['full_name'],
            'email' => $data['email'],
            'password' => $data['password'], // 'hashed' cast hashes it
            'role' => $data['role'],
            'branch_id' => $data['branch_id'] ?? null,
        ]);

        $this->audit->log($user, 'auth.register', $user, [], $request);

        return $user;
    }

    /**
     * Check credentials and start the session. Throws a 401 (not a 422)
     * on bad credentials — the frontend maps 401 to "wrong email or
     * password" and shows the message.
     */
    public function login(Request $request, array $data): User
    {
        $user = User::where('email', $data['email'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            if ($user) {
                $this->audit->log($user, 'auth.login_failed', $user, [], $request);
            }
            abort(401, 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');
        }

        if ((bool) ($data['remember'] ?? false)) {
            // "Remember me" keeps the session for 7 days; otherwise the
            // session lifetime from SESSION_LIFETIME (8 hours).
            config(['session.lifetime' => 60 * 24 * 7]);
        }

        // Explicit web guard: the default guard may have been switched to
        // 'sanctum' by an earlier auth:sanctum request in the same process.
        Auth::guard('web')->login($user, (bool) ($data['remember'] ?? false));
        $request->session()->regenerate();

        $this->audit->log($user, 'auth.login', $user, [], $request);

        return $user;
    }

    public function logout(Request $request): void
    {
        $user = $request->user();

        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        if ($user) {
            $this->audit->log($user, 'auth.logout', $user, [], $request);
        }
    }

    /**
     * Always "succeeds", even when the email is unknown — the response
     * must never reveal whether an email is registered.
     */
    public function requestPasswordReset(string $email, Request $request): void
    {
        $user = User::where('email', $email)->first();

        if ($user) {
            Password::sendResetLink(['email' => $user->email]);
            $this->audit->log($user, 'auth.password_reset.requested', $user, [], $request);
        }
    }

    /**
     * Find a reset token and return its email.
     * Unknown or already-used token → 404; expired token → 410.
     */
    public function verifyResetToken(string $token): string
    {
        $record = DB::table('password_reset_tokens')
            ->get()
            ->first(fn ($row) => Hash::check($token, $row->token));

        if (! $record) {
            abort(404, 'الرابط ده مش صحيح. اطلب رابط جديد.');
        }

        $expiresAt = Carbon::parse($record->created_at)
            ->addMinutes((int) config('auth.passwords.users.expire'));

        if ($expiresAt->isPast()) {
            abort(410, 'الرابط ده انتهت صلاحيته (ساعة واحدة). اطلب رابط جديد.');
        }

        return $record->email;
    }

    public function resetPassword(array $data, Request $request): User
    {
        $email = $this->verifyResetToken($data['token']);
        $user = User::where('email', $email)->firstOrFail();

        DB::transaction(function () use ($user, $data): void {
            $user->update(['password' => $data['password']]);
            DB::table('password_reset_tokens')->where('email', $user->email)->delete();
        });

        $this->audit->log($user, 'auth.password_reset.completed', $user, [], $request);

        return $user->fresh();
    }

    /** Shared by the invite "show" and "accept" endpoints. */
    public function findInvitationOrFail(string $token): Invitation
    {
        $invite = Invitation::findByToken($token);

        if (! $invite) {
            abort(404, 'رابط الدعوة ده مش صحيح. اطلب دعوة جديدة من إدارة النظام.');
        }
        if ($invite->isUsed()) {
            abort(410, 'الدعوة دي مستخدمة قبل كده. لو محتاج حساب، اطلب دعوة جديدة.');
        }
        if ($invite->isExpired()) {
            abort(410, 'الدعوة دي انتهت صلاحيتها. اطلب دعوة جديدة من إدارة النظام.');
        }

        return $invite;
    }

    public function acceptInvitation(Invitation $invite, string $password, Request $request): User
    {
        if (User::where('email', $invite->email)->exists()) {
            abort(409, 'البريد ده مسجّل قبل كده. جرّب تسجّل دخول.');
        }

        $user = DB::transaction(function () use ($invite, $password): User {
            $user = User::create([
                'full_name' => $invite->full_name,
                'email' => $invite->email,
                'password' => $password,
                'role' => $invite->role,
                'branch_id' => $invite->branch_id,
            ]);
            $invite->markUsed();

            return $user;
        });

        $this->audit->log($user, 'auth.invite.accepted', $user, [], $request);

        return $user;
    }

    public function updateProfile(User $user, string $fullName, Request $request): User
    {
        $user->update(['full_name' => $fullName]);

        $this->audit->log($user, 'auth.profile.updated', $user, [], $request);

        return $user->fresh();
    }

    /** @throws ValidationException */
    public function changePassword(User $user, string $currentPassword, string $newPassword, Request $request): void
    {
        if (! Hash::check($currentPassword, $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => 'كلمة المرور الحالية مش صحيحة.',
            ]);
        }

        $user->update(['password' => $newPassword]);

        $this->audit->log($user, 'auth.password.changed', $user, [], $request);
    }
}
