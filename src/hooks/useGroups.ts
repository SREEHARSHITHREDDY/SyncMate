import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface GroupMember {
  id: string;
  user_id: string;
  added_at: string;
  profile?: { name: string; email: string; avatar_color?: string };
}

export interface Group {
  id: string;
  creator_id: string;
  name: string;
  created_at: string;
  members?: GroupMember[];
}

export function useGroups() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const groupsQuery = useQuery({
    queryKey: ["groups", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await (supabase as any)
        .from("groups")
        .select("*, group_members(id, user_id, added_at, profiles(name, email, avatar_color))")
        .eq("creator_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []).map((g: any) => ({
        ...g,
        members: (g.group_members || []).map((m: any) => ({
          ...m,
          profile: m.profiles,
        })),
      })) as Group[];
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000, // 5min — groups are stable
  });

  const createGroup = useMutation({
    mutationFn: async (name: string) => {
      if (!user) throw new Error("Not logged in");
      const { data, error } = await (supabase as any)
        .from("groups")
        .insert({ creator_id: user.id, name: name.trim() })
        .select()
        .single();
      if (error) throw error;
      return data as Group;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["groups"] }),
  });

  const deleteGroup = useMutation({
    mutationFn: async (groupId: string) => {
      const { error } = await (supabase as any)
        .from("groups")
        .delete()
        .eq("id", groupId)
        .eq("creator_id", user?.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["groups"] }),
  });

  const addMember = useMutation({
    mutationFn: async ({ groupId, userId }: { groupId: string; userId: string }) => {
      const { error } = await (supabase as any)
        .from("group_members")
        .insert({ group_id: groupId, user_id: userId });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["groups"] }),
  });

  const removeMember = useMutation({
    mutationFn: async ({ groupId, userId }: { groupId: string; userId: string }) => {
      const { error } = await (supabase as any)
        .from("group_members")
        .delete()
        .eq("group_id", groupId)
        .eq("user_id", userId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["groups"] }),
  });

  return {
    groups: groupsQuery.data || [],
    groupsLoading: groupsQuery.isLoading,
    createGroup,
    deleteGroup,
    addMember,
    removeMember,
  };
}
