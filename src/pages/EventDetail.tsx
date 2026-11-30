import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AvailabilityGrid } from "@/components/AvailabilityGrid";
import { CommitmentPanel } from "@/components/CommitmentPanel";
import { LifecycleTracker } from "@/components/LifecycleTracker";
import { FreezePlanButton } from "@/components/FreezePlanButton";
import { EditEventDialog } from "@/components/EditEventDialog";
import { EventComments } from "@/components/EventComments";
import { AvailabilityPoll } from "@/components/AvailabilityPoll";
import { EventReactions } from "@/components/EventReactions";
import { usePlanLifecycle, LifecycleStatus } from "@/hooks/usePlanLifecycle";
import { Calendar, Clock, ArrowLeft, Loader2, Flag, Share2, RefreshCw, Pencil } from "lucide-react";
import { toast } from "sonner";
import { format, parseISO, isPast } from "date-fns";
import { useGoogleCalendar } from "@/hooks/useGoogleCalendar";

export default function EventDetail() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const { eventId } = useParams<{ eventId: string }>();

  useEffect(() => {
    if (!loading && !user) navigate("/auth");
  }, [user, loading, navigate]);

  const eventQuery = useQuery({
    queryKey: ["event-detail", eventId],
    queryFn: async () => {
      if (!eventId) throw new Error("No event ID");
      const { data, error } = await supabase
        .from("events")
        .select("*")
        .eq("id", eventId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!eventId && !!user,
  });

  const { setSuggestedTime, updateLifecycle } = usePlanLifecycle(eventId || "");
  const { connected: gcalConnected, syncing: gcalSyncing, pushEvent } = useGoogleCalendar();

  const [editOpen, setEditOpen] = useState(false);

  const event = eventQuery.data;
  const isCreator = event?.creator_id === user?.id;
  const rsvpDeadline = (event as any)?.rsvp_deadline as string | null | undefined;
  const rsvpLocked = rsvpDeadline ? isPast(parseISO(rsvpDeadline)) : false;
  const lifecycleStatus = (event?.lifecycle_status || "proposed") as LifecycleStatus;

  if (eventQuery.isLoading) {
    return (
      <AppLayout>
        <div className="container px-4 py-8 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </AppLayout>
    );
  }

  if (!event) {
    return (
      <AppLayout>
        <div className="container px-4 py-8 text-center">
          <h2 className="text-xl font-semibold mb-2">Event not found</h2>
          <Link to="/dashboard">
            <Button variant="outline">Back to Dashboard</Button>
          </Link>
        </div>
      </AppLayout>
    );
  }

  const priorityColors: Record<string, string> = {
    low: "bg-priority-low",
    medium: "bg-priority-medium",
    high: "bg-priority-high",
  };

  return (
    <AppLayout>
      <div className="container px-4 py-6 md:py-8 max-w-3xl">
        {/* Header */}
        <div className="mb-6 animate-fade-in">
          <Link to="/dashboard">
            <Button variant="ghost" size="sm" className="gap-1 mb-3 -ml-2">
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </Link>

          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold mb-1">{event.title}</h1>

              <div className="flex items-center gap-3 text-sm text-muted-foreground flex-wrap">
                <span className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {format(parseISO(event.event_date), "EEEE, MMMM d, yyyy")}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {event.event_time.slice(0, 5)}
                </span>
                <span className="flex items-center gap-1">
                  <Flag className="h-3.5 w-3.5" />
                  <span className={`h-2 w-2 rounded-full ${priorityColors[event.priority] || ""}`} />
                  {event.priority}
                </span>
              </div>
              {event.description && (
                <p className="text-muted-foreground mt-2">{event.description}</p>
              )}
              <EventReactions eventId={event.id} />
            </div>
            <div className="flex gap-2 shrink-0">
              {isCreator && (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => setEditOpen(true)}
                >
                  <Pencil className="h-4 w-4" />
                  Edit
                </Button>
              )}
              {gcalConnected && isCreator && (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={gcalSyncing}
                  onClick={() => pushEvent(event.id)}
                >
                  {gcalSyncing
                    ? <Loader2 className="h-4 w-4 animate-spin" />
                    : <RefreshCw className="h-4 w-4" />
                  }
                  {(event as any).google_calendar_event_id ? "Re-sync" : "Sync to Google"}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => {
                  const token = (event as any).share_token;
                  if (!token) {
                    toast.error("Share link not available yet. Try refreshing.");
                    return;
                  }
                  const link = `${window.location.origin}/rsvp/${token}`;
                  navigator.clipboard.writeText(link).then(() => {
                    toast.success("RSVP link copied to clipboard!");
                  }).catch(() => {
                    toast.info(`Share this link: ${link}`);
                  });
                }}
              >
                <Share2 className="h-4 w-4" />
                Share & RSVP
              </Button>
            </div>
          </div>
        </div>

        {/* Lifecycle Tracker */}
        <Card className="mb-4 animate-fade-in-up" style={{ animationDelay: "0.05s" }}>
          <CardContent className="pt-4 pb-4">
            <LifecycleTracker currentStatus={lifecycleStatus} />
            {/* Suggested time display */}
            {event.suggested_date && (
              <div className="mt-3 p-3 rounded-lg border bg-primary/5">
                <p className="text-xs text-muted-foreground mb-0.5">Best Suggested Time</p>
                <p className="text-sm font-medium text-primary">
                  {format(parseISO(event.suggested_date), "MMM d, yyyy")} ·{" "}
                  {event.suggested_start_time?.slice(0, 5)} – {event.suggested_end_time?.slice(0, 5)}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Lifecycle actions for creator */}
        {isCreator && (
          <div className="flex gap-2 flex-wrap mb-4">
            {lifecycleStatus === "proposed" && (
              <Button size="sm" variant="outline" onClick={() => updateLifecycle.mutate("availability_collected")}>
                Mark Availability Collected
              </Button>
            )}
            {lifecycleStatus === "suggested" && (
              <Button size="sm" variant="outline" onClick={() => updateLifecycle.mutate("confirmed")}>
                Confirm Plan
              </Button>
            )}
            {lifecycleStatus === "confirmed" && (
              <FreezePlanButton eventId={event.id} isFrozen={event.is_frozen} isCreator={isCreator} />
            )}
          </div>
        )}

        {/* Freeze indicator (non-creator) */}
        {!isCreator && event.is_frozen && (
          <div className="mb-4">
            <FreezePlanButton eventId={event.id} isFrozen={true} isCreator={false} />
          </div>
        )}

        {/* Main content grid */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* Availability Grid */}
          <AvailabilityGrid
            eventId={event.id}
            eventDate={event.event_date}
            isCreator={isCreator}
            onSelectBestSlot={(date, start, end) => {
              setSuggestedTime.mutate({ date, start, end });
            }}
          />

          {/* Availability Poll */}
          <AvailabilityPoll eventId={event.id} eventCreatedBy={event.creator_id} />

          {/* Commitment Panel */}
          {rsvpDeadline && (
            <div className={`flex items-center gap-2 text-sm px-1 ${rsvpLocked ? "text-orange-500" : "text-muted-foreground"}`}>
              <span>{rsvpLocked ? "🔒 RSVP closed" : "⏰ RSVP deadline:"}</span>
              {!rsvpLocked && <span className="font-medium">{format(parseISO(rsvpDeadline), "MMM d, yyyy")}</span>}
            </div>
          )}
          <CommitmentPanel eventId={event.id} isParticipant={!isCreator} rsvpLocked={rsvpLocked} />

          {/* Comments */}
          <div className="mt-4 p-4 rounded-xl border bg-card">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <span>Comments</span>
            </h3>
            <EventComments eventId={event.id} />
          </div>
        </div>
      </div>

      {isCreator && (
        <EditEventDialog
          event={event as any}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}
    </AppLayout>
  );
}
