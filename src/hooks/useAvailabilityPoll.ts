import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface PollSlot {
  label: string;  // e.g. "Saturday 3pm"
  iso: string;    // ISO string for ordering
}

export interface Poll {
  id: string;
  event_id: string;
  created_by: string;
  question: string;
  slots: PollSlot[];
  closes_at: string | null;
  created_at: string;
}

export interface PollVote {
  id: string;
  poll_id: string;
  user_id: string;
  slot_index: number;
}

export interface PollWithVotes extends Poll {
  votes: PollVote[];
  /** vote counts indexed by slot_index */
  voteCounts: number[];
  /** which slot indices the current user has voted for */
  myVotes: number[];
}

export function useAvailabilityPoll(eventId: string) {
  const { user } = useAuth();
  const qc = useQueryClient();

  const pollQuery = useQuery({
    queryKey: ["poll", eventId],
    queryFn: async (): Promise<PollWithVotes | null> => {
      const { data: poll, error } = await (supabase as any)
        .from("polls")
        .select("*")
        .eq("event_id", eventId)
        .maybeSingle();

      if (error) throw error;
      if (!poll) return null;

      const { data: votes, error: ve } = await (supabase as any)
        .from("poll_votes")
        .select("*")
        .eq("poll_id", poll.id);

      if (ve) throw ve;

      const pollVotes: PollVote[] = votes ?? [];
      const slots: PollSlot[] = poll.slots ?? [];
      const voteCounts = slots.map((_: PollSlot, i: number) =>
        pollVotes.filter((v: PollVote) => v.slot_index === i).length
      );
      const myVotes = pollVotes
        .filter((v: PollVote) => v.user_id === user?.id)
        .map((v: PollVote) => v.slot_index);

      return { ...poll, votes: pollVotes, voteCounts, myVotes };
    },
    enabled: !!eventId && !!user,
    staleTime: 2 * 60 * 1000, // 2min — mutations invalidate immediately
  });

  const createPoll = useMutation({
    mutationFn: async ({
      question,
      slots,
      closesAt,
    }: {
      question: string;
      slots: PollSlot[];
      closesAt?: string;
    }) => {
      const { error } = await (supabase as any).from("polls").insert({
        event_id: eventId,
        created_by: user!.id,
        question,
        slots,
        closes_at: closesAt ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["poll", eventId] }),
  });

  const toggleVote = useMutation({
    mutationFn: async ({
      pollId,
      slotIndex,
      hasVoted,
    }: {
      pollId: string;
      slotIndex: number;
      hasVoted: boolean;
    }) => {
      if (hasVoted) {
        const { error } = await (supabase as any)
          .from("poll_votes")
          .delete()
          .eq("poll_id", pollId)
          .eq("user_id", user!.id)
          .eq("slot_index", slotIndex);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from("poll_votes").insert({
          poll_id: pollId,
          user_id: user!.id,
          slot_index: slotIndex,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["poll", eventId] }),
  });

  const deletePoll = useMutation({
    mutationFn: async (pollId: string) => {
      const { error } = await (supabase as any)
        .from("polls")
        .delete()
        .eq("id", pollId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["poll", eventId] }),
  });

  return { poll: pollQuery.data, isLoading: pollQuery.isLoading, createPoll, toggleVote, deletePoll };
}
