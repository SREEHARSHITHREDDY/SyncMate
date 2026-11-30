import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Calendar, Users, Bell, Clock, ArrowRight, ListTodo, Search, X, HelpCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useState, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useFriends } from "@/hooks/useFriends";
import { useEvents, EventWithResponse } from "@/hooks/useEvents";
import { useNotifications } from "@/hooks/useNotifications";
import { useUserActionItems } from "@/hooks/useUserActionItems";
import { Button } from "@/components/ui/button";
import { format, isToday, isTomorrow, parseISO, isPast } from "date-fns";
import { EventInviteCard } from "@/components/EventInviteCard";
import { SwipeableEventCard } from "@/components/SwipeableEventCard";
import { EditEventDialog } from "@/components/EditEventDialog";
import { PriorityFilter } from "@/components/PriorityFilter";
import { CompletedFilter } from "@/components/CompletedFilter";
import { CancelOccurrenceDialog } from "@/components/CancelOccurrenceDialog";
import { MyActionItems } from "@/components/MyActionItems";
import { GuidedDemoTour, hasSeenDashboardTour, markDashboardTourSeen } from "@/components/GuidedDemoTour";

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
};

export default function Dashboard() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const { pendingRequests } = useFriends();
  // FIX 9: use upcomingEvents (future only) instead of all events for dashboard stats
  const { upcomingEvents, pendingInvites } = useEvents();
  const { unreadCount } = useNotifications();
  const { totalCount: actionItemCount, overdueCount: overdueActionItems } = useUserActionItems();
  const [editingEvent, setEditingEvent] = useState<EventWithResponse | null>(null);
  const [cancellingEvent, setCancellingEvent] = useState<EventWithResponse | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<"all" | "low" | "medium" | "high">("all");
  const [showCompleted, setShowCompleted] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showTour, setShowTour] = useState(false);

  useEffect(() => {
    if (!loading && !user) navigate("/auth");
  }, [user, loading, navigate]);

  // Auto-show tour for first-time users (once user is loaded and not loading)
  useEffect(() => {
    if (!loading && user && !hasSeenDashboardTour()) {
      // Small delay so the dashboard renders first
      const timer = setTimeout(() => setShowTour(true), 800);
      return () => clearTimeout(timer);
    }
  }, [loading, user]);

  const userName = user?.user_metadata?.name || "there";

  // FIX 9: filter from upcomingEvents not all events
  const filteredEvents = useMemo(() => {
    let filtered = upcomingEvents;
    if (priorityFilter !== "all") {
      filtered = filtered.filter((e) => e.priority === priorityFilter);
    }
    if (!showCompleted) {
      filtered = filtered.filter((e) => !e.is_completed);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          (e.description || "").toLowerCase().includes(q)
      );
    }
    return filtered;
  }, [upcomingEvents, priorityFilter, showCompleted, searchQuery]);

  const completedCount = useMemo(() => {
    return upcomingEvents.filter((e) => e.is_completed).length;
  }, [upcomingEvents]);

  const upcomingEventsList = filteredEvents.slice(0, 5);

  // FIX 4: nextEvent must be in the FUTURE — skip events that already started
  // FIX 9: count only non-completed upcoming events
  const activeUpcomingCount = useMemo(() => {
    return upcomingEvents.filter((e) => !e.is_completed).length;
  }, [upcomingEvents]);

  const nextEvent = useMemo(() => {
    const now = new Date();
    return upcomingEvents
      .filter((e) => !e.is_completed)
      .find((e) => {
        const eventDateTime = new Date(`${e.event_date}T${e.event_time}`);
        return eventDateTime > now;
      });
  }, [upcomingEvents]);

  // FIX 4: getTimeUntilNextEvent no longer returns negative values
  const getTimeUntilNextEvent = () => {
    if (!nextEvent) return null;
    const eventDateTime = new Date(`${nextEvent.event_date}T${nextEvent.event_time}`);
    const now = new Date();
    const diffMs = eventDateTime.getTime() - now.getTime();

    // Should never be negative since nextEvent is always in the future now,
    // but guard just in case
    if (diffMs <= 0) return "Soon";

    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);

    if (diffDays > 0) return `${diffDays}d`;
    if (diffHours > 0) return `${diffHours}h`;
    if (diffMins > 0) return `${diffMins}m`;
    return "Soon";
  };

  const formatEventDate = (dateStr: string, timeStr: string) => {
    const date = parseISO(dateStr);
    if (isToday(date)) return `Today, ${timeStr.slice(0, 5)}`;
    if (isTomorrow(date)) return `Tomorrow, ${timeStr.slice(0, 5)}`;
    return `${format(date, "EEE, MMM d")}, ${timeStr.slice(0, 5)}`;
  };

  return (
    <AppLayout>
      {/* Guided Tour */}
      <GuidedDemoTour
        open={showTour}
        variant="dashboard"
        onClose={() => {
          markDashboardTourSeen();
          setShowTour(false);
        }}
        onComplete={() => {
          markDashboardTourSeen();
          setShowTour(false);
        }}
      />

      <div className="container px-4 py-6 md:py-8">
        {/* Welcome */}
        <div className="mb-6 md:mb-8 animate-fade-in flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-semibold mb-2">
              {getGreeting()}, {userName}! 👋
            </h1>
            <p className="text-muted-foreground">Here's what's happening with your plans</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 gap-2 mt-1"
            onClick={() => setShowTour(true)}
          >
            <HelpCircle className="h-4 w-4" />
            Take a Tour
          </Button>
        </div>

        {/* Stats Cards */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-8">
          <Card className="card-hover animate-fade-in" style={{ animationDelay: "0.1s" }}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Upcoming Events
              </CardTitle>
              <Calendar className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              {/* FIX 9: use activeUpcomingCount instead of events.filter(...).length */}
              <div className="text-2xl font-bold">{activeUpcomingCount}</div>
              <p className="text-xs text-muted-foreground">Active</p>
            </CardContent>
          </Card>

          <Card className="card-hover animate-fade-in" style={{ animationDelay: "0.15s" }}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Friend Requests
              </CardTitle>
              <Users className="h-4 w-4 text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{pendingRequests.length}</div>
              <p className="text-xs text-muted-foreground">Pending</p>
            </CardContent>
          </Card>

          <Card className="card-hover animate-fade-in" style={{ animationDelay: "0.2s" }}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Action Items
              </CardTitle>
              <ListTodo className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{actionItemCount}</div>
              <p className="text-xs text-muted-foreground">
                {overdueActionItems > 0 ? `${overdueActionItems} overdue` : "Assigned to you"}
              </p>
            </CardContent>
          </Card>

          <Card className="card-hover animate-fade-in" style={{ animationDelay: "0.25s" }}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Completed
              </CardTitle>
              <Bell className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{completedCount}</div>
              <p className="text-xs text-muted-foreground">Done</p>
            </CardContent>
          </Card>

          {/* FIX 4: Next Event card now always shows a future event — no more negative times */}
          <Card className="card-hover animate-fade-in" style={{ animationDelay: "0.3s" }}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Next Event
              </CardTitle>
              <Clock className="h-4 w-4 text-info" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{getTimeUntilNextEvent() || "—"}</div>
              <p className="text-xs text-muted-foreground truncate">
                {nextEvent ? nextEvent.title : "No upcoming events"}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* My Action Items */}
        <div className="mb-6">
          <MyActionItems />
        </div>

        {/* Upcoming Events */}
        <Card className="animate-fade-in" style={{ animationDelay: "0.3s" }}>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Upcoming Plans</CardTitle>
              <CardDescription>
                {upcomingEventsList.length > 0
                  ? "Swipe right on mobile to mark as complete"
                  : "Your scheduled events will appear here"}
              </CardDescription>
            </div>
            <Link to="/calendar">
              <Button size="sm" className="gap-2">
                Calendar
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search events…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-7 py-1.5 text-sm rounded-md border border-input bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <PriorityFilter value={priorityFilter} onChange={setPriorityFilter} />
              <CompletedFilter showCompleted={showCompleted} onChange={setShowCompleted} />
            </div>
            {upcomingEventsList.length > 0 ? (
              <div className="space-y-4">
                {upcomingEventsList.map((event) => (
                  <SwipeableEventCard
                    key={event.id}
                    event={event}
                    onEdit={setEditingEvent}
                    onCancelOccurrence={setCancellingEvent}
                  />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
                  <Calendar className="h-8 w-8 text-primary" />
                </div>
                <h3 className="text-lg font-medium mb-2">
                  {searchQuery.trim() ? "No results found" : showCompleted ? "No events yet" : "No active events"}
                </h3>
                <p className="text-muted-foreground max-w-sm mb-4">
                  {searchQuery.trim()
                    ? `No events match "${searchQuery}". Try a different search.`
                    : showCompleted
                    ? "Start by creating an event or adding friends to plan something together!"
                    : completedCount > 0
                    ? "All your events are completed! Toggle the filter to see them."
                    : "Start by creating an event or adding friends to plan something together!"}
                </p>
                <Link to="/calendar">
                  <Button className="gap-2">
                    Go to Calendar
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pending Event Invites */}
        {pendingInvites.length > 0 && (
          <Card className="animate-fade-in mt-6" style={{ animationDelay: "0.35s" }}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-warning" />
                Event Invitations
              </CardTitle>
              <CardDescription>
                You have {pendingInvites.length} pending invitation
                {pendingInvites.length > 1 ? "s" : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                {pendingInvites.map((invite) => (
                  <EventInviteCard key={invite.id} event={invite} />
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <EditEventDialog
          event={editingEvent}
          open={!!editingEvent}
          onOpenChange={(open) => !open && setEditingEvent(null)}
        />
        <CancelOccurrenceDialog
          event={cancellingEvent}
          open={!!cancellingEvent}
          onOpenChange={(open) => !open && setCancellingEvent(null)}
        />
      </div>
    </AppLayout>
  );
}