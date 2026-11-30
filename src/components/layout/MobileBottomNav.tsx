import { Link, useLocation } from "react-router-dom";
import { LayoutDashboard, Calendar, Users, Bell, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { useNotifications } from "@/hooks/useNotifications";
import { useState } from "react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Zap, ListTodo, FileText, BarChart3, Settings, User, Crown, LogOut, Sun, Moon } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/hooks/useTheme";
import { useNavigate } from "react-router-dom";

const primaryNav = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/friends", label: "Friends", icon: Users },
  { href: "/notifications", label: "Alerts", icon: Bell },
];

const moreNav = [
  { href: "/find-time", label: "Find Time", icon: Zap },
  { href: "/my-tasks", label: "My Tasks", icon: ListTodo },
  { href: "/groups", label: "Groups", icon: Users },
  { href: "/templates", label: "Templates", icon: FileText },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/profile", label: "Profile", icon: User },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/pricing", label: "Upgrade to Pro", icon: Crown },
];

export function MobileBottomNav() {
  const location = useLocation();
  const { unreadCount } = useNotifications();
  const { user, signOut } = useAuth();
  const { isDark, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) => location.pathname.startsWith(href);

  const handleSignOut = async () => {
    setOpen(false);
    await signOut();
    navigate("/");
  };

  if (!user) return null;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 md:hidden border-t border-border/50 bg-background/95 backdrop-blur-md safe-area-inset-bottom">
      <div className="flex items-center justify-around px-2 py-1">
        {primaryNav.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              to={item.href}
              className={cn(
                "relative flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl transition-colors min-w-[56px]",
                active ? "text-primary" : "text-muted-foreground"
              )}
            >
              <div className={cn("relative", active && "")}>
                <item.icon className={cn("h-5 w-5", active && "stroke-[2.5px]")} />
                {item.href === "/notifications" && unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center leading-none">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </div>
              <span className={cn("text-[10px] font-medium", active ? "text-primary" : "text-muted-foreground")}>
                {item.label}
              </span>
              {active && (
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-6 rounded-full bg-primary" />
              )}
            </Link>
          );
        })}

        {/* More sheet */}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <button className="flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl text-muted-foreground min-w-[56px]">
              <Menu className="h-5 w-5" />
              <span className="text-[10px] font-medium">More</span>
            </button>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-2xl max-h-[80vh] overflow-y-auto">
            <div className="pt-2 pb-safe">
              <div className="w-10 h-1 bg-muted rounded-full mx-auto mb-6" />
              <div className="grid grid-cols-3 gap-3 mb-4">
                {moreNav.map((item) => (
                  <Link
                    key={item.href}
                    to={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex flex-col items-center gap-2 p-3 rounded-xl border border-border/50 transition-colors",
                      isActive(item.href)
                        ? "bg-primary/10 text-primary border-primary/20"
                        : "bg-secondary/50 text-foreground hover:bg-secondary"
                    )}
                  >
                    <item.icon className="h-5 w-5" />
                    <span className="text-xs font-medium text-center leading-tight">{item.label}</span>
                  </Link>
                ))}
              </div>
              <div className="border-t border-border/50 pt-4 space-y-2">
                <button
                  onClick={toggleTheme}
                  className="flex w-full items-center gap-3 px-4 py-3 rounded-xl bg-secondary/50 text-foreground hover:bg-secondary transition-colors"
                >
                  {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                  <span className="font-medium">{isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}</span>
                </button>
                <button
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-3 px-4 py-3 rounded-xl bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors"
                >
                  <LogOut className="h-5 w-5" />
                  <span className="font-medium">Sign Out</span>
                </button>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}
