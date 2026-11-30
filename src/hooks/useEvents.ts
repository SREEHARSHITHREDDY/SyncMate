import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { addDays, addWeeks, addMonths, parseISO, format } from "date-fns";

export interface Event {
  id: string;
  creator_id: string;
  title: string;
  description: string | null;
  event_date: string;
  event_time: string;
  end_time: string | null;
  color: string | null;
  priority: "low" | "medium" | "high";
  recurrence_rule: string | null;
  recurrence_end_date: string | null;
  rsvp_deadline: string | null;
  created_at: string;
  is_completed: boolean;
  category: string | null;
  _isRecurringInstance?: boolean; // virtual instances don't have their own DB row
}

export interface EventWithResponse extends Event {
  response?: "pending" | "yes" | "no" | "maybe";
  isCreator: boolean;
}

export function useEvents() {
  const { user, loading } = useAuth();

  const eventsQuery = useQuery({
    queryKey: ["events", user?.id],
    queryFn: async () => {
      if (!user) {
        return [];
      }

      // 🔥 DEBUG: Check actual Supabase session
      const { data: userData } = await supabase.auth.getUser();

      // 🔥 FETCH ALL EVENTS (NO FILTER FIRST)
      const { data: allEventsRaw, error: allError } = await supabase
        .from("events")
        .select("*")
        .order("event_date", { ascending: true });

      if (allError) throw allError;

      // 🔥 NOW FILTER MANUALLY (SAFE)
      const createdEvents = (allEventsRaw || []).filter(
        (e) => e.creator_id === user.id
      );

      // 🔥 Fetch invitations
      const { data: responses, error: responsesError } = await supabase
        .from("event_responses")
        .select("*, events(*)")
        .eq("user_id", user.id);

      if (responsesError) throw responsesError;

      const invitedEvents = (responses || [])
        .filter((r) => r.events != null)
        .map((r) => ({
          ...(r.events as unknown as Event),
          response: r.response as EventWithResponse["response"],
          isCreator: false,
        })) as EventWithResponse[];

      const createdWithFlag = createdEvents.map((e) => ({
        ...(e as unknown as Event),
        isCreator: true,
        response: "yes" as const,
      })) as EventWithResponse[];

      // 🔥 Combine + deduplicate
      const allEvents = [...createdWithFlag];
      for (const invited of invitedEvents) {
        if (!allEvents.some((e) => e.id === invited.id)) {
          allEvents.push(invited);
        }
      }

      allEvents.sort(
        (a, b) =>
          new Date(a.event_date).getTime() -
          new Date(b.event_date).getTime()
      );

      return allEvents;
    },

    // 🔥 CRITICAL FIXES
    enabled: !!user && !loading,   // wait for auth
    staleTime: 2 * 60 * 1000,     // 2min — mutations + realtime invalidate on change
  });

  // 🔥 Upcoming events (for dashboard), with recurring expansion
  const today = new Date().toISOString().split("T")[0];
  const maxFuture = addMonths(new Date(), 3); // show up to 3 months of recurrences

  const upcomingEvents = (() => {
    const base = (eventsQuery.data || []).filter((e) => e.event_date >= today);
    const expanded: EventWithResponse[] = [];

    for (const event of base) {
      expanded.push(event);
      const rule = event.recurrence_rule;
      if (!rule || rule === "none") continue;

      let cursor = parseISO(event.event_date);
      const endBound = event.recurrence_end_date
        ? parseISO(event.recurrence_end_date)
        : maxFuture;

      // generate up to 20 future instances
      for (let i = 0; i < 20; i++) {
        if (rule === "daily") cursor = addDays(cursor, 1);
        else if (rule === "weekly") cursor = addWeeks(cursor, 1);
        else if (rule === "monthly") cursor = addMonths(cursor, 1);

        if (cursor > endBound || cursor > maxFuture) break;

        expanded.push({
          ...event,
          event_date: format(cursor, "yyyy-MM-dd"),
          id: `${event.id}_${format(cursor, "yyyyMMdd")}`, // virtual id
          _isRecurringInstance: true,
        });
      }
    }

    expanded.sort((a, b) => a.event_date.localeCompare(b.event_date));
    return expanded;
  })();

  const pendingInvitesQuery = useQuery({
    queryKey: ["event-invites", user?.id],
    queryFn: async () => {
      if (!user) return [];

      const { data, error } = await supabase
        .from("event_responses")
        .select("*, events(*)")
        .eq("user_id", user.id)
        .eq("response", "pending");

      if (error) throw error;

      return (data || [])
        .filter((r) => r.events != null)
        .map((r) => ({
          ...(r.events as unknown as Event),
          responseId: r.id,
          response: r.response,
        }));
    },
    enabled: !!user && !loading,
    staleTime: 30 * 1000, // 30s — pending invites are more time-sensitive
  });

  return {
    events: eventsQuery.data || [],
    upcomingEvents,
    eventsLoading: eventsQuery.isLoading || loading,
    pendingInvites: pendingInvitesQuery.data || [],
    pendingInvitesLoading: pendingInvitesQuery.isLoading,
  };
}