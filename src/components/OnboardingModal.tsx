import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronRight, Users, Calendar, Sparkles } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useOnboarding } from "@/hooks/useOnboarding";
import { useAuth } from "@/contexts/AuthContext";

const AVATAR_COLORS = [
  "#16a34a", // green (brand)
  "#2563eb", // blue
  "#9333ea", // purple
  "#dc2626", // red
  "#ea580c", // orange
  "#0891b2", // cyan
  "#db2777", // pink
  "#65a30d", // lime
];

const STEPS = [
  { id: 1, label: "Your profile", icon: Sparkles },
  { id: 2, label: "Add a friend", icon: Users },
  { id: 3, label: "First event", icon: Calendar },
];

interface OnboardingModalProps {
  open: boolean;
}

export function OnboardingModal({ open }: OnboardingModalProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { complete } = useOnboarding();

  const [step, setStep] = useState(1);
  const [name, setName] = useState(user?.user_metadata?.full_name ?? "");
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);
  const [friendEmail, setFriendEmail] = useState("");
  const [friendLoading, setFriendLoading] = useState(false);
  const [friendSent, setFriendSent] = useState(false);
  const [saving, setSaving] = useState(false);

  const initials = name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "?";

  const handleStep1Next = async () => {
    if (!name.trim()) { toast.error("Please enter your name"); return; }
    setStep(2);
  };

  const handleSendFriendRequest = async () => {
    if (!friendEmail.trim()) { setStep(3); return; }
    setFriendLoading(true);
    try {
      // Find user by email
      const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, name")
        .eq("email", friendEmail.trim().toLowerCase())
        .single();

      if (!profiles) {
        toast.error("No SyncMates user found with that email");
        setFriendLoading(false);
        return;
      }

      // Send friend request
      const { error } = await supabase.from("friendships").insert({
        requester_id: user!.id,
        receiver_id: profiles.user_id,
        status: "pending",
      });

      if (error) {
        if (error.code === "23505") toast.info("Friend request already sent!");
        else throw error;
      } else {
        toast.success(`Friend request sent to ${profiles.name}!`);
        setFriendSent(true);
      }
    } catch (err: any) {
      toast.error(err.message || "Something went wrong");
    } finally {
      setFriendLoading(false);
      setTimeout(() => setStep(3), 800);
    }
  };

  const handleFinish = async (goCreate = false) => {
    setSaving(true);
    try {
      await complete.mutateAsync({ name: name.trim(), avatar_color: avatarColor });
      if (goCreate) navigate("/create-event");
    } catch (err: any) {
      toast.error(err.message || "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open}>
      <DialogContent
        className="sm:max-w-md p-0 overflow-hidden gap-0"
        // No close button — must complete or skip
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        {/* Progress bar */}
        <div className="h-1 bg-muted">
          <div
            className="h-full bg-green-500 transition-all duration-500"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>

        {/* Step indicators */}
        <div className="flex items-center justify-center gap-6 pt-5 pb-2 px-6">
          {STEPS.map((s) => (
            <div key={s.id} className="flex flex-col items-center gap-1">
              <div
                className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                  step > s.id
                    ? "bg-green-500 text-white"
                    : step === s.id
                    ? "bg-green-500/20 text-green-600 ring-2 ring-green-500"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {step > s.id ? <Check className="h-3.5 w-3.5" /> : s.id}
              </div>
              <span className="text-[10px] text-muted-foreground hidden sm:block">{s.label}</span>
            </div>
          ))}
        </div>

        {/* Step 1: Name + colour */}
        {step === 1 && (
          <div className="px-6 pb-6 pt-4 space-y-5">
            <div>
              <h2 className="text-xl font-bold">Welcome to SyncMates 🎉</h2>
              <p className="text-muted-foreground text-sm mt-1">Let's set up your profile in 60 seconds.</p>
            </div>

            {/* Avatar preview */}
            <div className="flex justify-center">
              <div
                className="h-20 w-20 rounded-full flex items-center justify-center text-2xl font-bold text-white shadow-lg transition-colors duration-200"
                style={{ backgroundColor: avatarColor }}
              >
                {initials}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="onboard-name">Your name</Label>
              <Input
                id="onboard-name"
                placeholder="e.g. Harshith"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                onKeyDown={(e) => e.key === "Enter" && handleStep1Next()}
              />
            </div>

            <div className="space-y-2">
              <Label>Pick your colour</Label>
              <div className="flex gap-2 flex-wrap">
                {AVATAR_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setAvatarColor(color)}
                    className="h-8 w-8 rounded-full transition-transform hover:scale-110 focus:outline-none"
                    style={{ backgroundColor: color }}
                  >
                    {avatarColor === color && (
                      <Check className="h-4 w-4 text-white mx-auto" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <Button className="w-full bg-green-600 hover:bg-green-700" onClick={handleStep1Next}>
              Continue <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        )}

        {/* Step 2: Add first friend */}
        {step === 2 && (
          <div className="px-6 pb-6 pt-4 space-y-5">
            <div>
              <h2 className="text-xl font-bold">Add your first friend 👥</h2>
              <p className="text-muted-foreground text-sm mt-1">
                SyncMates works best with friends. Enter their email to send a request.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="friend-email">Friend's email</Label>
              <Input
                id="friend-email"
                type="email"
                placeholder="friend@gmail.com"
                value={friendEmail}
                onChange={(e) => setFriendEmail(e.target.value)}
                autoFocus
                onKeyDown={(e) => e.key === "Enter" && handleSendFriendRequest()}
              />
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setStep(3)}
              >
                Skip for now
              </Button>
              <Button
                className="flex-1 bg-green-600 hover:bg-green-700"
                onClick={handleSendFriendRequest}
                disabled={friendLoading || friendSent}
              >
                {friendSent ? (
                  <><Check className="h-4 w-4 mr-1" /> Sent!</>
                ) : friendLoading ? "Sending..." : (
                  <>Send Request <ChevronRight className="h-4 w-4 ml-1" /></>
                )}
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: First event */}
        {step === 3 && (
          <div className="px-6 pb-6 pt-4 space-y-5">
            <div>
              <h2 className="text-xl font-bold">You're all set, {name.split(" ")[0]}! 🚀</h2>
              <p className="text-muted-foreground text-sm mt-1">
                Want to create your first event now, or explore the app first?
              </p>
            </div>

            {/* Quick explainer */}
            <div className="rounded-xl bg-muted/50 p-4 space-y-2.5 text-sm">
              <div className="flex items-start gap-2">
                <span className="text-base">⚡</span>
                <span><strong>Find Free Time</strong> — see when everyone is free at a glance</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-base">🔗</span>
                <span><strong>RSVP Links</strong> — share events with anyone, no login needed</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-base">🤖</span>
                <span><strong>AI Assistant</strong> — just say "coffee with Sam next Friday 10am"</span>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => handleFinish(false)}
                disabled={saving}
              >
                Explore first
              </Button>
              <Button
                className="flex-1 bg-green-600 hover:bg-green-700"
                onClick={() => handleFinish(true)}
                disabled={saving}
              >
                {saving ? "Saving..." : <>Create event <Calendar className="h-4 w-4 ml-1" /></>}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
