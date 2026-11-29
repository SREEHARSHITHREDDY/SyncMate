import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Check, Plus, Trash2, BarChart2, X } from "lucide-react";
import { useAvailabilityPoll, PollSlot } from "@/hooks/useAvailabilityPoll";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

interface Props {
  eventId: string;
  eventCreatedBy: string;
}

export function AvailabilityPoll({ eventId, eventCreatedBy }: Props) {
  const { user } = useAuth();
  const { poll, isLoading, createPoll, toggleVote, deletePoll } =
    useAvailabilityPoll(eventId);

  const isOrganiser = user?.id === eventCreatedBy;

  // Create-poll form state
  const [creating, setCreating] = useState(false);
  const [question, setQuestion] = useState("When works best for you?");
  const [slotInputs, setSlotInputs] = useState<string[]>(["", ""]);

  if (isLoading) return null;

  /* ── CREATE form ── */
  if (!poll && isOrganiser && creating) {
    const addSlot = () => setSlotInputs((s) => [...s, ""]);
    const removeSlot = (i: number) =>
      setSlotInputs((s) => s.filter((_, idx) => idx !== i));
    const updateSlot = (i: number, v: string) =>
      setSlotInputs((s) => s.map((x, idx) => (idx === i ? v : x)));

    const handleCreate = async () => {
      const filled = slotInputs.filter((s) => s.trim());
      if (filled.length < 2) {
        toast.error("Add at least 2 time options");
        return;
      }
      const slots: PollSlot[] = filled.map((label) => ({
        label,
        iso: new Date().toISOString(), // placeholder; ordering by label
      }));
      await createPoll.mutateAsync({ question, slots });
      setCreating(false);
      toast.success("Poll created!");
    };

    return (
      <Card className="mt-4">
        <CardHeader className="pb-2 flex-row items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-primary" />
            Create Availability Poll
          </CardTitle>
          <Button size="icon" variant="ghost" onClick={() => setCreating(false)}>
            <X className="w-4 h-4" />
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label className="text-xs">Question</Label>
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="mt-1 text-sm"
            />
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Time options</Label>
            {slotInputs.map((val, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  placeholder={`Option ${i + 1} e.g. "Saturday 3pm"`}
                  value={val}
                  onChange={(e) => updateSlot(i, e.target.value)}
                  className="text-sm"
                />
                {slotInputs.length > 2 && (
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => removeSlot(i)}
                  >
                    <X className="w-3 h-3" />
                  </Button>
                )}
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              className="w-full text-xs"
              onClick={addSlot}
            >
              <Plus className="w-3 h-3 mr-1" /> Add option
            </Button>
          </div>
          <Button
            className="w-full"
            onClick={handleCreate}
            disabled={createPoll.isPending}
          >
            {createPoll.isPending ? "Creating…" : "Create Poll"}
          </Button>
        </CardContent>
      </Card>
    );
  }

  /* ── NO POLL YET ── */
  if (!poll) {
    if (!isOrganiser) return null;
    return (
      <div className="mt-4">
        <Button
          variant="outline"
          size="sm"
          className="w-full text-xs"
          onClick={() => setCreating(true)}
        >
          <BarChart2 className="w-3 h-3 mr-1" /> Add availability poll
        </Button>
      </div>
    );
  }

  /* ── SHOW POLL ── */
  const maxVotes = Math.max(...poll.voteCounts, 1);

  return (
    <Card className="mt-4">
      <CardHeader className="pb-2 flex-row items-center justify-between">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <BarChart2 className="w-4 h-4 text-primary" />
          {poll.question}
        </CardTitle>
        {isOrganiser && (
          <Button
            size="icon"
            variant="ghost"
            className="text-destructive"
            onClick={() =>
              deletePoll.mutateAsync(poll.id).then(() =>
                toast.success("Poll deleted")
              )
            }
          >
            <Trash2 className="w-3 h-3" />
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-2">
        {poll.slots.map((slot, i) => {
          const hasVoted = poll.myVotes.includes(i);
          const count = poll.voteCounts[i];
          const pct = Math.round((count / maxVotes) * 100);

          return (
            <button
              key={i}
              onClick={() =>
                toggleVote.mutate({
                  pollId: poll.id,
                  slotIndex: i,
                  hasVoted,
                })
              }
              className={`w-full text-left rounded-lg border px-3 py-2 transition-colors ${
                hasVoted
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50"
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium">{slot.label}</span>
                <div className="flex items-center gap-1">
                  {hasVoted && (
                    <Check className="w-3 h-3 text-primary" />
                  )}
                  <Badge variant="secondary" className="text-xs px-1.5 py-0">
                    {count} vote{count !== 1 ? "s" : ""}
                  </Badge>
                </div>
              </div>
              {/* progress bar */}
              <div className="h-1 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </button>
          );
        })}
        <p className="text-xs text-muted-foreground pt-1">
          Tap a slot to toggle your vote
        </p>
      </CardContent>
    </Card>
  );
}
