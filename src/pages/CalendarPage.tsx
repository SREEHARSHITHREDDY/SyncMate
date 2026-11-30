import { useState, useMemo, useEffect } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Plus, Filter } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { useEvents, EventWithResponse } from "@/hooks/useEvents";
import { format, addMonths, subMonths, addWeeks, subWeeks, addDays, subDays, addYears, subYears } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CalendarDayView } from "@/components/calendar/CalendarDayView";
import { CalendarWeekView } from "@/components/calendar/CalendarWeekView";
import { CalendarMonthView, CalendarTask } from "@/components/calendar/CalendarMonthView";
import { CalendarYearView } from "@/components/calendar/CalendarYearView";
import { CalendarMiniMonth } from "@/components/calendar/CalendarMiniMonth";
import { EventDetailsSidebar } from "@/components/calendar/EventDetailsSidebar";
import { CategoryFilter } from "@/components/calendar/CategoryFilter";
import { QuickEventDialog } from "@/components/calendar/QuickEventDialog";
import { EditEventDialog } from "@/components/EditEventDialog";
import { CategoryType } from "@/lib/eventCategories";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface EventException {
  id: string;
  event_id: string;
  exception_date: string;
}

type ViewMode = "day" | "week" | "month" | "year";

export default function CalendarPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const { events, upcomingEvents } = useEvents();
  // Use upcomingEvents so recurring instances are expanded on the calendar
  const allCalendarEvents = useMemo(() => {
    // merge past events (not in upcomingEvents) with expanded upcoming
    const today = new Date().toISOString().split("T")[0];
    const past = events.filter((e) => e.event_date < today);
    return [...past, ...upcomingEvents];
  }, [events, upcomingEvents]);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [selectedEvent, setSelectedEvent] = useState<(EventWithResponse & { isCancelled?: boolean }) | null>(null);
  const [selectedCategories, setSelectedCategories] = useState<CategoryType[]>([]);
  const [quickEventOpen, setQuickEventOpen] = useState(false);
  const [quickEventDate, setQuickEventDate] = useState<Date>();
  const [quickEventTime, setQuickEventTime] = useState<string>();
  const [editEventOpen, setEditEventOpen] = useState(false);
  const [eventToEdit, setEventToEdit] = useState<EventWithResponse | null>(null);

  const { data: allExceptions = [] } = useQuery({
    queryKey: ["all-event-exceptions", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const eventIds = events.map(e => e.id);
      if (eventIds.length === 0) return [];
      const { data, error } = await supabase
        .from("event_exceptions")
        .select("*")
        .in("event_id", eventIds);
      if (error) throw error;
      return data as EventException[];
    },
    enabled: !!user && events.length > 0,
  });

  // FIX: Fetch tasks and reminders with due dates to show on calendar
  const { data: calendarTasks = [] } = useQuery({
    queryKey: ["calendar-tasks", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await (supabase as any)
        .from("action_items")
        .select("id, content, due_date, is_completed, item_type, priority")
        .eq("assignee_id", user.id)
        .eq("is_completed", false)
        .not("due_date", "is", null);
      if (error) throw error;
      return (data || []) as CalendarTask[];
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 2,
  });

  const eventsWithStatus = useMemo(() => {
    let filtered = allCalendarEvents.map((event) => {
      const isCancelled = allExceptions.some(
        ex => ex.event_id === event.id && ex.exception_date === event.event_date
      );
      return { ...event, isCancelled };
    });
    if (selectedCategories.length > 0) {
      filtered = filtered.filter(event =>
        selectedCategories.includes(((event as any).category || "default") as CategoryType)
      );
    }
    return filtered;
  }, [events, allExceptions, selectedCategories]);

  useEffect(() => {
    if (!loading && !user) navigate("/auth");
  }, [user, loading, navigate]);

  const goToPrev = () => {
    switch (viewMode) {
      case "day": setSelectedDate(subDays(selectedDate, 1)); break;
      case "week": setSelectedDate(subWeeks(selectedDate, 1)); break;
      case "month": setSelectedDate(subMonths(selectedDate, 1)); break;
      case "year": setSelectedDate(subYears(selectedDate, 1)); break;
    }
  };

  const goToNext = () => {
    switch (viewMode) {
      case "day": setSelectedDate(addDays(selectedDate, 1)); break;
      case "week": setSelectedDate(addWeeks(selectedDate, 1)); break;
      case "month": setSelectedDate(addMonths(selectedDate, 1)); break;
      case "year": setSelectedDate(addYears(selectedDate, 1)); break;
    }
  };

  const goToToday = () => setSelectedDate(new Date());

  const getHeaderTitle = () => {
    switch (viewMode) {
      case "day": return format(selectedDate, "d MMMM yyyy");
      case "week": return format(selectedDate, "MMMM yyyy");
      case "month": return format(selectedDate, "MMMM yyyy");
      case "year": return format(selectedDate, "yyyy");
    }
  };

  const handleDateClick = (date: Date) => {
    setSelectedDate(date);
    if (viewMode === "month" || viewMode === "year") setViewMode("day");
  };

  const handleMonthClick = (date: Date) => {
    setSelectedDate(date);
    setViewMode("month");
  };

  const handleEventClick = (event: EventWithResponse) => {
    const eventWithStatus = eventsWithStatus.find(e => e.id === event.id);
    setSelectedEvent(eventWithStatus || { ...event, isCancelled: false });
    if (event.isCreator) {
      setEventToEdit(event);
      setEditEventOpen(true);
    }
  };

  const handleTimeSlotClick = (date: Date, time: string) => {
    setQuickEventDate(date);
    setQuickEventTime(time);
    setQuickEventOpen(true);
  };

  const handleCategoryToggle = (category: CategoryType) => {
    setSelectedCategories(prev =>
      prev.includes(category)
        ? prev.filter(c => c !== category)
        : [...prev, category]
    );
  };

  return (
    <AppLayout>
      <div className="h-[calc(100vh-4rem)] md:h-[calc(100vh-4rem)] flex flex-col" style={{ height: 'calc(100dvh - 4rem - env(safe-area-inset-bottom, 0px))' }}>
        {/* Top Navigation Bar */}
        <div className="flex-shrink-0 border-b border-border bg-background px-3 md:px-4 py-2 md:py-3">
          {/* Row 1: title + actions */}
          <div className="flex items-center justify-between gap-2 mb-2 md:mb-0">
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" className="h-7 w-7 md:h-8 md:w-8" onClick={goToPrev}>
                <ChevronLeft className="h-3.5 w-3.5 md:h-4 md:w-4" />
              </Button>
              <Button variant="outline" size="icon" className="h-7 w-7 md:h-8 md:w-8" onClick={goToNext}>
                <ChevronRight className="h-3.5 w-3.5 md:h-4 md:w-4" />
              </Button>
              <h1 className="text-base md:text-xl font-semibold">{getHeaderTitle()}</h1>
            </div>

            <div className="flex items-center gap-1.5 md:gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-1 h-7 md:h-9 text-xs md:text-sm px-2 md:px-3">
                    <Filter className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Filter</span>
                    {selectedCategories.length > 0 && (
                      <span className="bg-primary text-primary-foreground px-1 py-0.5 rounded text-xs">
                        {selectedCategories.length}
                      </span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto" align="end">
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Filter by Category</p>
                    <CategoryFilter
                      selectedCategories={selectedCategories}
                      onCategoryToggle={handleCategoryToggle}
                    />
                  </div>
                </PopoverContent>
              </Popover>

              <Button variant="outline" size="sm" className="h-7 md:h-9 text-xs md:text-sm px-2 md:px-3" onClick={goToToday}>Today</Button>

              <Button size="sm" className="gap-1 h-7 md:h-9 text-xs md:text-sm px-2 md:px-3" onClick={() => {
                setQuickEventDate(selectedDate);
                setQuickEventTime("09:00");
                setQuickEventOpen(true);
              }}>
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Create</span>
              </Button>
            </div>
          </div>

          {/* Row 2 (mobile): view tabs on their own row */}
          <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as ViewMode)}>
            <TabsList className="bg-secondary w-full md:w-auto">
              <TabsTrigger value="day" className="flex-1 md:flex-none px-3 md:px-4 text-xs md:text-sm">Day</TabsTrigger>
              <TabsTrigger value="week" className="flex-1 md:flex-none px-3 md:px-4 text-xs md:text-sm">Week</TabsTrigger>
              <TabsTrigger value="month" className="flex-1 md:flex-none px-3 md:px-4 text-xs md:text-sm">Month</TabsTrigger>
              <TabsTrigger value="year" className="flex-1 md:flex-none px-3 md:px-4 text-xs md:text-sm">Year</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Main Content */}
        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 overflow-auto p-4">
            {viewMode === "day" && (
              <CalendarDayView
                selectedDate={selectedDate}
                events={eventsWithStatus}
                onEventClick={handleEventClick}
                onTimeSlotClick={handleTimeSlotClick}
              />
            )}
            {viewMode === "week" && (
              <CalendarWeekView
                selectedDate={selectedDate}
                events={eventsWithStatus}
                onDateClick={handleDateClick}
                onEventClick={handleEventClick}
                onTimeSlotClick={handleTimeSlotClick}
              />
            )}
            {viewMode === "month" && (
              <CalendarMonthView
                selectedDate={selectedDate}
                events={eventsWithStatus}
                tasks={calendarTasks}
                onDateClick={handleDateClick}
                onEventClick={handleEventClick}
              />
            )}
            {viewMode === "year" && (
              <CalendarYearView
                selectedDate={selectedDate}
                events={eventsWithStatus}
                onMonthClick={handleMonthClick}
              />
            )}
          </div>

          {/* Right Sidebar */}
          <div className="w-72 border-l border-border p-4 flex-shrink-0 overflow-auto hidden lg:block">
            <div className="mb-6">
              <CalendarMiniMonth
                selectedDate={selectedDate}
                onDateClick={(date) => {
                  setSelectedDate(date);
                  if (viewMode === "year") setViewMode("day");
                }}
                onMonthChange={setSelectedDate}
              />
            </div>

            {selectedEvent && (
              <div className="border-t border-border pt-4">
                <EventDetailsSidebar event={selectedEvent} />
                {selectedEvent.isCreator && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full mt-4"
                    onClick={() => {
                      setEventToEdit(selectedEvent);
                      setEditEventOpen(true);
                    }}
                  >
                    Edit Event
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <QuickEventDialog
        open={quickEventOpen}
        onOpenChange={setQuickEventOpen}
        initialDate={quickEventDate}
        initialTime={quickEventTime}
      />

      <EditEventDialog
        event={eventToEdit}
        open={editEventOpen}
        onOpenChange={setEditEventOpen}
      />
    </AppLayout>
  );
}