<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ResetPasswordLink extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(
        private readonly string $token,
    ) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = rtrim((string) config('app.frontend_url'), '/').'/reset-password?token='.$this->token;

        return (new MailMessage)
            ->subject('إعادة تعيين كلمة المرور — وَفِّر')
            ->line('اطلبت إعادة تعيين كلمة المرور لحسابك في وَفِّر.')
            ->action('إعادة تعيين كلمة المرور', $url)
            ->line('الرابط ده صالح لمدة ساعة واحدة بس، ويستخدم مرة واحدة.')
            ->line('لو مطلبتش إعادة التعيين، تجاهل الرسالة دي.');
    }
}
