import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Send, Trash2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow, parseISO } from "date-fns";

interface Comment {
  id: string;
  user_id: string;
  content: string;
  created_at: string;
  profiles: {
    name: string | null;
    avatar_color: string | null;
  } | null;
}

interface EventCommentsProps {
  eventId: string;
}

export function EventComments({ eventId }: EventCommentsProps) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: comments = [], isLoading } = useQuery<Comment[]>({
    queryKey: ["event-comments", eventId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("event_comments")
        .select("id, user_id, content, created_at, profiles(name, avatar_color)")
        .eq("event_id", eventId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data as unknown as Comment[]) || [];
    },
    enabled: !!eventId && !!user,
    refetchInterval: 15000, // poll every 15s — simple live feel
  });

  // Scroll to bottom when new comments arrive
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [comments.length]);

  const addComment = useMutation({
    mutationFn: async (content: string) => {
      const { error } = await supabase
        .from("event_comments")
        .insert({ event_id: eventId, user_id: user!.id, content });
      if (error) throw error;
    },
    onSuccess: () => {
      setText("");
      qc.invalidateQueries({ queryKey: ["event-comments", eventId] });
    },
    onError: () => toast.error("Failed to post comment"),
  });

  const deleteComment = useMutation({
    mutationFn: async (commentId: string) => {
      const { error } = await supabase
        .from("event_comments")
        .delete()
        .eq("id", commentId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["event-comments", eventId] }),
    onError: () => toast.error("Failed to delete comment"),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > 500) return;
    addComment.mutate(trimmed);
  };

  const getInitials = (name: string | null) =>
    name
      ? name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
      : "?";

  return (
    <div className="flex flex-col gap-3">
      {/* Comment list */}
      {isLoading ? (
        <p className="text-sm text-muted-foreground text-center py-4">Loading comments…</p>
      ) : comments.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <MessageCircle className="h-8 w-8 text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">No comments yet. Start the conversation!</p>
        </div>
      ) : (
        <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
          {comments.map((c) => {
            const isMine = c.user_id === user?.id;
            const name = c.profiles?.name || "Member";
            const color = c.profiles?.avatar_color || "#16a34a";
            return (
              <div key={c.id} className={`flex gap-2.5 ${isMine ? "flex-row-reverse" : ""}`}>
                {/* Avatar */}
                <div
                  className="h-7 w-7 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0 mt-0.5"
                  style={{ backgroundColor: color }}
                >
                  {getInitials(name)}
                </div>

                {/* Bubble */}
                <div className={`group flex flex-col max-w-[75%] ${isMine ? "items-end" : "items-start"}`}>
                  <span className="text-xs text-muted-foreground mb-0.5 px-1">
                    {isMine ? "You" : name} · {formatDistanceToNow(parseISO(c.created_at), { addSuffix: true })}
                  </span>
                  <div className="flex items-end gap-1.5">
                    {isMine && (
                      <button
                        onClick={() => deleteComment.mutate(c.id)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <div
                      className={`px-3 py-2 rounded-2xl text-sm leading-relaxed ${
                        isMine
                          ? "bg-primary text-primary-foreground rounded-tr-sm"
                          : "bg-muted rounded-tl-sm"
                      }`}
                    >
                      {c.content}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      )}

      {/* Input */}
      <form onSubmit={handleSubmit} className="flex gap-2 pt-1 border-t">
        <input
          type="text"
          placeholder="Add a comment…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          className="flex-1 px-3 py-2 text-sm rounded-md border border-input bg-background focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <Button
          type="submit"
          size="sm"
          className="gap-1.5 shrink-0"
          disabled={!text.trim() || addComment.isPending}
        >
          <Send className="h-3.5 w-3.5" />
          Post
        </Button>
      </form>
      {text.length > 400 && (
        <p className="text-xs text-muted-foreground text-right -mt-2">{text.length}/500</p>
      )}
    </div>
  );
}
