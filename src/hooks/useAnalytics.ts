import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface ActivityDay {
  day: string;
  count: number;
}

export interface AnalyticsData {
  events_created: number;
  events_attended: number;
  friends_count: number;
  rsvps_sent: number;
  polls_created: number;
  poll_votes: number;
  reactions_given: number;
  events_this_month: number;
  activity_30d: ActivityDay[];
}

export function useAnalytics() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["analytics", user?.id],
    enabled: !!user,
    staleTime: 5 * 60 * 1000, // 5 min
    queryFn: async (): Promise<AnalyticsData> => {
      const { data, error } = await supabase.rpc("get_user_analytics" as any, {
        p_user_id: user!.id,
      });
      if (error) throw error;
      return data as AnalyticsData;
    },
  });
}
