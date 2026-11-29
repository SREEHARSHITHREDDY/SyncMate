import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useNotificationPreferences } from "@/hooks/useNotificationPreferences";
import { Bell, Mail, Clock } from "lucide-react";

export function NotificationPreferences() {
  const { prefs, isLoading, updatePrefs } = useNotificationPreferences();

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent className="space-y-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }

  const toggle = (key: keyof typeof prefs) => {
    updatePrefs.mutate({ [key]: !prefs[key] });
  };

  return (
    <div className="space-y-4">
      {/* Email reminders */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Mail className="h-4 w-4" />
            Email Notifications
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <Label htmlFor="email_enabled" className="cursor-pointer">
              <span className="font-medium">Enable email notifications</span>
              <p className="text-xs text-muted-foreground mt-0.5">
                Receive event reminders and updates by email
              </p>
            </Label>
            <Switch
              id="email_enabled"
              checked={prefs.email_enabled}
              onCheckedChange={() => toggle("email_enabled")}
              disabled={updatePrefs.isPending}
            />
          </div>

          {prefs.email_enabled && (
            <>
              <div className="flex items-center justify-between pl-1">
                <Label htmlFor="remind_1_hour" className="cursor-pointer">
                  <span className="text-sm">1-hour reminders</span>
                  <p className="text-xs text-muted-foreground">
                    Email 1 hour before an event starts
                  </p>
                </Label>
                <Switch
                  id="remind_1_hour"
                  checked={prefs.remind_1_hour}
                  onCheckedChange={() => toggle("remind_1_hour")}
                  disabled={updatePrefs.isPending}
                />
              </div>

              <div className="flex items-center justify-between pl-1">
                <Label htmlFor="remind_1_day" className="cursor-pointer">
                  <span className="text-sm">1-day reminders</span>
                  <p className="text-xs text-muted-foreground">
                    Email 24 hours before an event starts
                  </p>
                </Label>
                <Switch
                  id="remind_1_day"
                  checked={prefs.remind_1_day}
                  onCheckedChange={() => toggle("remind_1_day")}
                  disabled={updatePrefs.isPending}
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* In-app notifications */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Bell className="h-4 w-4" />
            In-App Notifications
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <Label htmlFor="notify_invites" className="cursor-pointer">
              <span className="text-sm font-medium">Event invites</span>
              <p className="text-xs text-muted-foreground">
                When someone invites you to an event
              </p>
            </Label>
            <Switch
              id="notify_invites"
              checked={prefs.notify_invites}
              onCheckedChange={() => toggle("notify_invites")}
              disabled={updatePrefs.isPending}
            />
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="notify_rsvp_updates" className="cursor-pointer">
              <span className="text-sm font-medium">RSVP updates</span>
              <p className="text-xs text-muted-foreground">
                When guests respond to your events
              </p>
            </Label>
            <Switch
              id="notify_rsvp_updates"
              checked={prefs.notify_rsvp_updates}
              onCheckedChange={() => toggle("notify_rsvp_updates")}
              disabled={updatePrefs.isPending}
            />
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="notify_reactions" className="cursor-pointer">
              <span className="text-sm font-medium">Reactions</span>
              <p className="text-xs text-muted-foreground">
                When someone reacts to your event
              </p>
            </Label>
            <Switch
              id="notify_reactions"
              checked={prefs.notify_reactions}
              onCheckedChange={() => toggle("notify_reactions")}
              disabled={updatePrefs.isPending}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
