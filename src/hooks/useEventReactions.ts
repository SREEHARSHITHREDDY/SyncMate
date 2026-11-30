import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export const EMOJI_OPTIONS = ["👍", "🎉", "❤️", "😂", "😮"] as const;
export type EmojiOption = typeof EMOJI_OPTIONS[number];

export interface Reaction {
  id: string;
  event_id: string;
  user_id: string;
  emoji: EmojiOption;
}

export interface ReactionSummary {
  emoji: EmojiOption;
  count: number;
  reacted: boolean; // current user has reacted with this emoji
}

export function useEventReactions(eventId: string) {
  const { user } = useAuth();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["reactions", eventId],
    queryFn: async (): Promise<ReactionSummary[]> => {
      const { data, error } = await (supabase as any)
        .from("event_reactions")
        .select("*")
        .eq("event_id", eventId);
      if (error) throw error;
      const rows: Reaction[] = data ?? [];
      return EMOJI_OPTIONS.map((emoji) => ({
        emoji,
        count: rows.filter((r) => r.emoji === emoji).length,
        reacted: rows.some((r) => r.emoji === emoji && r.user_id === user?.id),
      }));
    },
    enabled: !!eventId && !!user,
    staleTime: 30 * 1000, // 30s — toggling immediately invalidates
  });

  const toggle = useMutation({
    mutationFn: async ({ emoji, reacted }: { emoji: EmojiOption; reacted: boolean }) => {
      if (reacted) {
        const { error } = await (supabase as any)
          .from("event_reactions")
          .delete()
          .eq("event_id", eventId)
          .eq("user_id", user!.id)
          .eq("emoji", emoji);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any)
          .from("event_reactions")
          .insert({ event_id: eventId, user_id: user!.id, emoji });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reactions", eventId] }),
  });

  return { reactions: query.data ?? [], toggle };
}
