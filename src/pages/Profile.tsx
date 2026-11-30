import { useState, useRef, useEffect } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { User, Camera, Loader2, Trash2, Check, Globe } from "lucide-react";
import { useProfile } from "@/hooks/useProfile";
import { cn } from "@/lib/utils";

const AVATAR_COLORS = [
  "#16a34a", "#2563eb", "#9333ea", "#dc2626",
  "#ea580c", "#0891b2", "#db2777", "#65a30d",
];

// Common timezones grouped by region (Indian-first)
const TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Seoul",
  "Asia/Shanghai",
  "Asia/Karachi",
  "Asia/Dhaka",
  "Asia/Bangkok",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Moscow",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Sao_Paulo",
  "Africa/Nairobi",
  "Africa/Lagos",
  "Pacific/Auckland",
  "Australia/Sydney",
  "UTC",
];

const TZ_LABELS: Record<string, string> = {
  "Asia/Kolkata": "India (IST, UTC+5:30)",
  "Asia/Dubai": "Dubai (GST, UTC+4)",
  "Asia/Singapore": "Singapore (SGT, UTC+8)",
  "Asia/Tokyo": "Tokyo (JST, UTC+9)",
  "Asia/Seoul": "Seoul (KST, UTC+9)",
  "Asia/Shanghai": "Shanghai (CST, UTC+8)",
  "Asia/Karachi": "Karachi (PKT, UTC+5)",
  "Asia/Dhaka": "Dhaka (BST, UTC+6)",
  "Asia/Bangkok": "Bangkok (ICT, UTC+7)",
  "Europe/London": "London (GMT/BST)",
  "Europe/Paris": "Paris (CET, UTC+1)",
  "Europe/Berlin": "Berlin (CET, UTC+1)",
  "Europe/Moscow": "Moscow (MSK, UTC+3)",
  "America/New_York": "New York (ET)",
  "America/Chicago": "Chicago (CT)",
  "America/Denver": "Denver (MT)",
  "America/Los_Angeles": "Los Angeles (PT)",
  "America/Sao_Paulo": "São Paulo (BRT, UTC-3)",
  "Africa/Nairobi": "Nairobi (EAT, UTC+3)",
  "Africa/Lagos": "Lagos (WAT, UTC+1)",
  "Pacific/Auckland": "Auckland (NZST, UTC+12)",
  "Australia/Sydney": "Sydney (AEST, UTC+10)",
  "UTC": "UTC",
};

export default function Profile() {
  const { profile, isLoading, updateProfile, isUpdating, uploadAvatar, uploading, removeAvatar } = useProfile();
  const [name, setName] = useState("");
  const [avatarColor, setAvatarColor] = useState("#16a34a");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [hasChanges, setHasChanges] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile && !hasChanges) {
      setName(profile.name || "");
      setAvatarColor(profile.avatar_color || "#16a34a");
      setTimezone(profile.timezone || "Asia/Kolkata");
    }
  }, [profile?.name, profile?.avatar_color, profile?.timezone]);

  const markChanged = () => setHasChanges(true);

  const handleNameChange = (value: string) => {
    setName(value);
    markChanged();
  };

  const handleColorChange = (color: string) => {
    setAvatarColor(color);
    markChanged();
  };

  const handleTimezoneChange = (tz: string) => {
    setTimezone(tz);
    markChanged();
  };

  const handleSave = () => {
    updateProfile({ name: name.trim(), avatar_color: avatarColor, timezone });
    setHasChanges(false);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await uploadAvatar(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const getInitials = (n: string) =>
    n.split(" ").map((p) => p[0]).join("").toUpperCase().slice(0, 2);

  if (isLoading) {
    return (
      <AppLayout>
        <div className="container px-4 py-8 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="container px-4 py-6 md:py-8 max-w-2xl animate-fade-in space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <User className="h-5 w-5 text-primary" />
            </div>
            Profile
          </h1>
          <p className="text-muted-foreground mt-2">Manage your personal information</p>
        </div>

        {/* Avatar Card */}
        <Card>
          <CardHeader>
            <CardTitle>Profile Photo</CardTitle>
            <CardDescription>Upload a photo or choose an avatar colour</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col sm:flex-row items-center gap-6">
            {/* Avatar preview */}
            <div className="relative group shrink-0">
              <Avatar className="h-24 w-24 border-4 border-background shadow-lg">
                <AvatarImage src={profile?.avatar_url || undefined} alt={profile?.name} />
                <AvatarFallback
                  className="text-2xl text-white font-semibold"
                  style={{ backgroundColor: avatarColor }}
                >
                  {name ? getInitials(name) : "U"}
                </AvatarFallback>
              </Avatar>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className={cn(
                  "absolute inset-0 flex items-center justify-center rounded-full",
                  "bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity",
                  uploading && "opacity-100"
                )}
              >
                {uploading
                  ? <Loader2 className="h-6 w-6 text-white animate-spin" />
                  : <Camera className="h-6 w-6 text-white" />}
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileSelect} className="hidden" />
            </div>

            <div className="flex flex-col gap-3 w-full">
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                  {uploading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Uploading…</> : <><Camera className="h-4 w-4 mr-2" />Upload Photo</>}
                </Button>
                {profile?.avatar_url && (
                  <Button variant="ghost" size="icon" onClick={removeAvatar} className="text-destructive hover:text-destructive">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">JPG, PNG or GIF. Max 2 MB.</p>

              {/* Colour swatches */}
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-2">Avatar colour</p>
                <div className="flex gap-2 flex-wrap">
                  {AVATAR_COLORS.map((color) => (
                    <button
                      key={color}
                      onClick={() => handleColorChange(color)}
                      className={cn(
                        "h-7 w-7 rounded-full border-2 transition-transform hover:scale-110",
                        avatarColor === color ? "border-foreground scale-110" : "border-transparent"
                      )}
                      style={{ backgroundColor: color }}
                      aria-label={color}
                    />
                  ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Info Card */}
        <Card>
          <CardHeader>
            <CardTitle>Personal Information</CardTitle>
            <CardDescription>Update your display name, timezone, and email</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Display Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Enter your name"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" value={profile?.email || ""} disabled className="bg-muted" />
              <p className="text-xs text-muted-foreground">Email cannot be changed</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="timezone" className="flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5" /> Timezone
              </Label>
              <select
                id="timezone"
                value={timezone}
                onChange={(e) => handleTimezoneChange(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md border border-input bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>{TZ_LABELS[tz] || tz}</option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Used to display event times correctly
              </p>
            </div>

            <Button onClick={handleSave} disabled={!hasChanges || isUpdating} className="w-full sm:w-auto">
              {isUpdating
                ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving…</>
                : <><Check className="h-4 w-4 mr-2" />Save Changes</>}
            </Button>
          </CardContent>
        </Card>

        {/* Plan badge */}
        <Card>
          <CardHeader>
            <CardTitle>Plan</CardTitle>
            <CardDescription>Your current subscription</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <span className={cn(
                "px-3 py-1 rounded-full text-sm font-semibold",
                profile?.plan === "pro"
                  ? "bg-primary/10 text-primary"
                  : "bg-muted text-muted-foreground"
              )}>
                {profile?.plan === "pro" ? "Pro" : "Free"}
              </span>
              {profile?.plan !== "pro" && (
                <a href="/pricing" className="text-sm text-primary underline underline-offset-2">
                  Upgrade to Pro →
                </a>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
