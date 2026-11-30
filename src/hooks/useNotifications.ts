import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface AppNotification {
  id: string;
  user_id: string;
  type: "event_invite" | "rsvp_update" | "poll_vote" | "event_reminder" | "reaction";
  title: string;
  body: string;
  event_id: string | null;
  read: boolean;
  created_at: string;
}

export function useNotifications() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: async (): Promise<AppNotification[]> => {
      const { data, error } = await (supabase as any)
        .from("notifications")
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!user,
    staleTime: 30 * 1000, // 30s — realtime subscription keeps this fresh
  });

  // Realtime subscription — invalidate on new row
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        "postgres_changes" as any,
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          qc.invalidateQueries({ queryKey: ["notifications", user.id] });
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user, qc]);

  const markRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any)
        .from("notifications")
        .update({ read: true })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications", user?.id] }),
  });

  const markAllRead = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase as any)
        .from("notifications")
        .update({ read: true })
        .eq("user_id", user!.id)
        .eq("read", false);
      if (error) throw error;
    },
    onMutate: async () => {
      // Optimistic update — mark all as read instantly in the cache
      await qc.cancelQueries({ queryKey: ["notifications", user?.id] });
      const previous = qc.getQueryData(["notifications", user?.id]);
      qc.setQueryData(["notifications", user?.id], (old: AppNotification[] | undefined) =>
        (old ?? []).map((n) => ({ ...n, read: true }))
      );
      return { previous };
    },
    onError: (_err, _vars, context: any) => {
      // Roll back on error
      if (context?.previous) {
        qc.setQueryData(["notifications", user?.id], context.previous);
      }
    },
    onSettled: () => {
      // Small delay so DB write commits before we refetch
      setTimeout(() => {
        qc.invalidateQueries({ queryKey: ["notifications", user?.id] });
      }, 500);
    },
  });

  const deleteNotification = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any)
        .from("notifications")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications", user?.id] }),
  });

  const unreadCount = (query.data ?? []).filter((n) => !n.read).length;

  return {
    notifications: query.data ?? [],
    unreadCount,
    isLoading: query.isLoading,
    markRead,
    markAllRead,
    deleteNotification,
  };
}
