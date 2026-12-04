<?php

namespace App\Notifications;

use App\Models\PlantationEventRequest;
use Carbon\Carbon;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class EventRequestDateTakenNotification extends Notification
{
    use Queueable;

    public function __construct(
        private PlantationEventRequest $otherRequest,
        private string $takenDate,
    ) {}

    public function via(object $notifiable): array
    {
        if ($notifiable instanceof \App\Models\User) {
            return $notifiable->email ? ['database', 'mail'] : ['database'];
        }

        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $formattedDate = Carbon::parse($this->takenDate)->format('M j, Y');
        $eventName = $this->otherRequest->event_name;

        return (new MailMessage)
            ->subject("⚠️ Preferred Date Already Taken – {$eventName}")
            ->greeting("Hello, {$this->otherRequest->contact_person}!")
            ->line("We are writing to inform you that your preferred date (**{$formattedDate}**) for the event request **\"{$eventName}\"** has already been taken by another event approved by the MENRO Admin.")
            ->line("Only one event can be accommodated per day. Please edit your pending request or submit a new request with another available date.")
            ->salutation("Best regards,\nBAKAWATCH – MENRO Gloria, Oriental Mindoro");
    }

    public function toArray(object $notifiable): array
    {
        $formattedDate = Carbon::parse($this->takenDate)->format('M j, Y');

        return [
            'type' => 'event_request_date_taken',
            'request_id' => $this->otherRequest->id,
            'event_name' => $this->otherRequest->event_name,
            'preferred_date' => $this->takenDate,
            'message' => "⚠️ Your preferred date ({$formattedDate}) for \"{$this->otherRequest->event_name}\" was already taken by another approved event. Please choose another date.",
        ];
    }
}
