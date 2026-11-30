import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface NotificationPreferences {
  user_id?: string;
  email_enabled: boolean;
  remind_1_hour: boolean;
  remind_1_day: boolean;
  notify_invites: boolean;
  notify_rsvp_updates: boolean;
  notify_reactions: boolean;
  updated_at?: string;
}

const DEFAULTS: NotificationPreferences = {
  email_enabled: true,
  remind_1_hour: true,
  remind_1_day: true,
  notify_invites: true,
  notify_rsvp_updates: true,
  notify_reactions: false,
};

export function useNotificationPreferences() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: preferences, isLoading: preferencesLoading } = useQuery({
    queryKey: ["notification-preferences", user?.id],
    enabled: !!user,
    staleTime: 10 * 60 * 1000, // 10min — settings rarely change
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("notification_preferences")
        .select("*")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return (data as NotificationPreferences | null) ?? { ...DEFAULTS, user_id: user!.id };
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (updates: Partial<NotificationPreferences>) => {
      const { error } = await (supabase as any)
        .from("notification_preferences")
        .upsert(
          { user_id: user!.id, ...updates, updated_at: new Date().toISOString() },
          { onConflict: "user_id" }
        );
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notification-preferences"] });
    },
  });

  return {
    preferences: preferences ?? { ...DEFAULTS, user_id: user?.id },
    preferencesLoading,
    updatePreferences: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    // legacy alias used by some components
    prefs: preferences ?? { ...DEFAULTS, user_id: user?.id },
    updatePrefs: updateMutation,
  };
}
