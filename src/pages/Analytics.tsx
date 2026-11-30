import { AppLayout } from "@/components/layout/AppLayout";
import { useAnalytics } from "@/hooks/useAnalytics";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart3, CalendarDays, Users, ThumbsUp, ClipboardList, Vote, Smile, TrendingUp } from "lucide-react";
import { format, parseISO, subDays } from "date-fns";

// ── Heatmap ────────────────────────────────────────────────────────────────
function ActivityHeatmap({ data }: { data: { day: string; count: number }[] }) {
  const max = Math.max(...data.map((d) => d.count), 1);

  const color = (count: number) => {
    if (count === 0) return "bg-muted";
    const intensity = count / max;
    if (intensity < 0.25) return "bg-primary/25";
    if (intensity < 0.5)  return "bg-primary/50";
    if (intensity < 0.75) return "bg-primary/75";
    return "bg-primary";
  };

  // Group into weeks (7 columns)
  const weeks: { day: string; count: number }[][] = [];
  let week: { day: string; count: number }[] = [];
  data.forEach((d, i) => {
    week.push(d);
    if (week.length === 7 || i === data.length - 1) {
      weeks.push(week);
      week = [];
    }
  });

  return (
    <div>
      <div className="flex gap-1">
        {weeks.map((w, wi) => (
          <div key={wi} className="flex flex-col gap-1">
            {w.map((d) => (
              <div
                key={d.day}
                title={`${format(parseISO(d.day), "MMM d")}: ${d.count} action${d.count !== 1 ? "s" : ""}`}
                className={`h-3 w-3 rounded-sm ${color(d.count)} transition-colors`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-1 mt-2 text-xs text-muted-foreground">
        <span>Less</span>
        <div className="h-3 w-3 rounded-sm bg-muted" />
        <div className="h-3 w-3 rounded-sm bg-primary/25" />
        <div className="h-3 w-3 rounded-sm bg-primary/50" />
        <div className="h-3 w-3 rounded-sm bg-primary/75" />
        <div className="h-3 w-3 rounded-sm bg-primary" />
        <span>More</span>
      </div>
    </div>
  );
}

// ── Stat card ──────────────────────────────────────────────────────────────
function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  color = "text-primary",
}: {
  icon: React.ElementType;
  label: string;
  value: number;
  sub?: string;
  color?: string;
}) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="text-3xl font-bold mt-1">{value}</p>
            {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
          </div>
          <div className={`h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center ${color}`}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Mini bar chart ─────────────────────────────────────────────────────────
function MiniBarChart({ data }: { data: { day: string; count: number }[] }) {
  const max = Math.max(...data.map((d) => d.count), 1);
  // Show last 14 days as bars
  const last14 = data.slice(-14);

  return (
    <div className="flex items-end gap-0.5 h-16">
      {last14.map((d) => (
        <div
          key={d.day}
          className="flex-1 flex flex-col items-center justify-end"
          title={`${format(parseISO(d.day), "MMM d")}: ${d.count}`}
        >
          <div
            className="w-full rounded-t-sm bg-primary/70 hover:bg-primary transition-colors min-h-[2px]"
            style={{ height: `${Math.max((d.count / max) * 100, 4)}%` }}
          />
        </div>
      ))}
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────
export default function Analytics() {
  const { data, isLoading } = useAnalytics();

  const skeletonCards = Array.from({ length: 8 });

  return (
    <AppLayout>
      <div className="container px-4 py-6 md:py-8 max-w-4xl animate-fade-in">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <BarChart3 className="h-5 w-5 text-primary" />
            </div>
            Your Stats
          </h1>
          <p className="text-muted-foreground mt-2">
            A look at your activity on SyncMates
          </p>
        </div>

        {/* Activity heatmap */}
        <Card className="mb-6">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Activity — last 30 days
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-14 w-full" />
            ) : data?.activity_30d?.length ? (
              <div className="space-y-4">
                <ActivityHeatmap data={data.activity_30d} />
                <MiniBarChart data={data.activity_30d} />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No activity yet.</p>
            )}
          </CardContent>
        </Card>

        {/* Stat grid */}
        {isLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {skeletonCards.map((_, i) => (
              <Card key={i}>
                <CardContent className="pt-6">
                  <Skeleton className="h-4 w-24 mb-2" />
                  <Skeleton className="h-8 w-16" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard
              icon={CalendarDays}
              label="Events created"
              value={data?.events_created ?? 0}
              sub={`${data?.events_this_month ?? 0} this month`}
            />
            <StatCard
              icon={Users}
              label="Events attended"
              value={data?.events_attended ?? 0}
            />
            <StatCard
              icon={Users}
              label="Friends"
              value={data?.friends_count ?? 0}
            />
            <StatCard
              icon={ThumbsUp}
              label="RSVPs sent"
              value={data?.rsvps_sent ?? 0}
            />
            <StatCard
              icon={ClipboardList}
              label="Polls created"
              value={data?.polls_created ?? 0}
            />
            <StatCard
              icon={Vote}
              label="Poll votes"
              value={data?.poll_votes ?? 0}
            />
            <StatCard
              icon={Smile}
              label="Reactions given"
              value={data?.reactions_given ?? 0}
            />
            <StatCard
              icon={TrendingUp}
              label="Total actions"
              value={
                (data?.events_created ?? 0) +
                (data?.rsvps_sent ?? 0) +
                (data?.poll_votes ?? 0) +
                (data?.reactions_given ?? 0)
              }
              sub="events + RSVPs + votes + reactions"
            />
          </div>
        )}
      </div>
    </AppLayout>
  );
}
