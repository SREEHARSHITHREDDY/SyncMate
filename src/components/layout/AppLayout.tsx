import { ReactNode } from "react";
import { Navbar } from "./Navbar";
import { MobileBottomNav } from "./MobileBottomNav";
import { AIAssistantButton } from "@/components/AIAssistantButton";
import { PwaInstallBanner } from "@/components/PwaInstallBanner";
import { OnboardingModal } from "@/components/OnboardingModal";
import { useOnboarding } from "@/hooks/useOnboarding";

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const { showOnboarding } = useOnboarding();

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      {/* pb-16 on mobile so content doesn't hide behind bottom nav */}
      <main className="animate-fade-in pb-16 md:pb-0">
        {children}
      </main>
      <footer className="border-t border-border/50 py-4 mt-8 mb-16 md:mb-0">
        <p className="text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} SyncMates. All rights reserved.
        </p>
      </footer>
      <MobileBottomNav />
      <AIAssistantButton />
      <PwaInstallBanner />
      <OnboardingModal open={showOnboarding} />
    </div>
  );
}
