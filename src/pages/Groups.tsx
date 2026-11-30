import { useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Users, Plus, Trash2, UserPlus, UserMinus, ChevronDown, ChevronUp } from "lucide-react";
import { useGroups } from "@/hooks/useGroups";
import { useFriends } from "@/hooks/useFriends";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

export default function Groups() {
  const { user } = useAuth();
  const { groups, groupsLoading, createGroup, deleteGroup, addMember, removeMember } = useGroups();
  const { friends } = useFriends();
  const [newGroupName, setNewGroupName] = useState("");
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);

  const getFriendUserId = (friend: typeof friends[0]) =>
    friend.requester_id === user?.id ? friend.receiver_id : friend.requester_id;

  const handleCreate = async () => {
    if (!newGroupName.trim()) return;
    try {
      await createGroup.mutateAsync(newGroupName.trim());
      setNewGroupName("");
      toast.success("Group created!");
    } catch (e: any) {
      toast.error(e.message || "Failed to create group");
    }
  };

  const handleDelete = async (groupId: string) => {
    try {
      await deleteGroup.mutateAsync(groupId);
      toast.success("Group deleted");
    } catch (e: any) {
      toast.error(e.message || "Failed to delete group");
    }
  };

  const handleAddMember = async (groupId: string, userId: string) => {
    try {
      await addMember.mutateAsync({ groupId, userId });
    } catch (e: any) {
      toast.error(e.message || "Failed to add member");
    }
  };

  const handleRemoveMember = async (groupId: string, userId: string) => {
    try {
      await removeMember.mutateAsync({ groupId, userId });
    } catch (e: any) {
      toast.error(e.message || "Failed to remove member");
    }
  };

  return (
    <AppLayout>
      <div className="container px-4 py-6 md:py-8 max-w-2xl">
        <div className="mb-8">
          <h1 className="text-3xl font-semibold mb-2">Groups</h1>
          <p className="text-muted-foreground">Save friend groups to invite them all at once</p>
        </div>

        {/* Create group */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-base">New Group</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <Input
                placeholder="Group name (e.g. College Gang, Work Team)"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreate()}
                maxLength={50}
              />
              <Button onClick={handleCreate} disabled={!newGroupName.trim() || createGroup.isPending} className="gap-2 shrink-0">
                <Plus className="h-4 w-4" />
                Create
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Groups list */}
        {groupsLoading ? (
          <div className="text-center py-12 text-muted-foreground">Loading groups…</div>
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
              <Users className="h-8 w-8 text-primary" />
            </div>
            <h3 className="text-lg font-medium mb-2">No groups yet</h3>
            <p className="text-muted-foreground max-w-xs">Create a group to quickly invite all your friends at once when creating events.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {groups.map((group) => {
              const isExpanded = expandedGroup === group.id;
              const memberIds = new Set((group.members || []).map((m) => m.user_id));
              const availableFriends = friends.filter(
                (f) => !memberIds.has(getFriendUserId(f))
              );

              return (
                <Card key={group.id} className="overflow-hidden">
                  <div
                    className="flex items-center gap-3 p-4 cursor-pointer hover:bg-secondary/30 transition-colors"
                    onClick={() => setExpandedGroup(isExpanded ? null : group.id)}
                  >
                    <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                      <Users className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold truncate">{group.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {group.members?.length || 0} member{(group.members?.length || 0) !== 1 ? "s" : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="text-xs">
                        {group.members?.length || 0}
                      </Badge>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDelete(group.id); }}
                        className="h-8 w-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      {isExpanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-border px-4 pb-4 pt-3 space-y-3">
                      {/* Current members */}
                      {(group.members || []).length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-muted-foreground mb-2">MEMBERS</p>
                          <div className="space-y-2">
                            {(group.members || []).map((member) => (
                              <div key={member.id} className="flex items-center gap-2.5">
                                <Avatar className="h-7 w-7">
                                  <AvatarFallback
                                    className="text-xs text-white"
                                    style={{ backgroundColor: member.profile?.avatar_color || "#16a34a" }}
                                  >
                                    {member.profile?.name?.slice(0, 2).toUpperCase() || "??"}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="flex-1 text-sm">{member.profile?.name || "Unknown"}</span>
                                <button
                                  onClick={() => handleRemoveMember(group.id, member.user_id)}
                                  className="h-7 w-7 flex items-center justify-center rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Add friends */}
                      {availableFriends.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-muted-foreground mb-2">ADD FRIENDS</p>
                          <div className="space-y-2">
                            {availableFriends.map((friend) => {
                              const friendId = getFriendUserId(friend);
                              const profile = friend.profile;
                              return (
                                <div key={friend.id} className="flex items-center gap-2.5">
                                  <Avatar className="h-7 w-7">
                                    <AvatarFallback className="text-xs bg-secondary">
                                      {profile?.name?.slice(0, 2).toUpperCase() || "??"}
                                    </AvatarFallback>
                                  </Avatar>
                                  <span className="flex-1 text-sm text-muted-foreground">{profile?.name || "Unknown"}</span>
                                  <button
                                    onClick={() => handleAddMember(group.id, friendId)}
                                    className="h-7 w-7 flex items-center justify-center rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                                  >
                                    <UserPlus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {friends.length === 0 && (
                        <p className="text-sm text-muted-foreground">Add friends first to put them in a group.</p>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
