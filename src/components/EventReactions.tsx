import { useEventReactions, EmojiOption } from "@/hooks/useEventReactions";
import { cn } from "@/lib/utils";

interface Props {
  eventId: string;
}

export function EventReactions({ eventId }: Props) {
  const { reactions, toggle } = useEventReactions(eventId);

  const active = reactions.filter((r) => r.count > 0 || r.reacted);
  const inactive = reactions.filter((r) => r.count === 0 && !r.reacted);

  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-3">
      {/* Active reactions (have votes) */}
      {active.map((r) => (
        <ReactionButton key={r.emoji} r={r} onToggle={() => toggle.mutate({ emoji: r.emoji, reacted: r.reacted })} />
      ))}

      {/* Add reaction picker */}
      <div className="relative group">
        <button className="flex items-center justify-center w-7 h-7 rounded-full border border-dashed border-muted-foreground/40 text-muted-foreground hover:border-primary/60 hover:text-primary transition-colors text-sm">
          +
        </button>
        {/* Hover popup */}
        <div className="absolute bottom-full left-0 mb-1 bg-popover border rounded-xl shadow-lg px-2 py-1.5 flex gap-1 opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-opacity z-50">
          {inactive.map((r) => (
            <button
              key={r.emoji}
              onClick={() => toggle.mutate({ emoji: r.emoji, reacted: false })}
              className="text-lg hover:scale-125 transition-transform p-0.5"
            >
              {r.emoji}
            </button>
          ))}
          {inactive.length === 0 && (
            <span className="text-xs text-muted-foreground px-1">All reacted!</span>
          )}
        </div>
      </div>
    </div>
  );
}

function ReactionButton({
  r,
  onToggle,
}: {
  r: { emoji: EmojiOption; count: number; reacted: boolean };
  onToggle: () => void;
}) {
  return (
    <button
      onClick={onToggle}
      className={cn(
        "flex items-center gap-1 px-2 py-0.5 rounded-full border text-sm transition-all",
        r.reacted
          ? "border-primary bg-primary/10 text-primary font-medium"
          : "border-border bg-muted/40 hover:border-primary/40"
      )}
    >
      <span>{r.emoji}</span>
      {r.count > 0 && <span className="text-xs">{r.count}</span>}
    </button>
  );
}
