import { useEffect, ReactNode } from "react";

// Apply theme immediately at module load to prevent flash before React mounts
const storedTheme = localStorage.getItem("theme") || "system";
const root = window.document.documentElement;
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
const resolved = storedTheme === "system" ? (prefersDark ? "dark" : "light") : storedTheme;
root.classList.remove("light", "dark");
root.classList.add(resolved);

interface ThemeProviderProps {
  children: ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  // Nothing to do — the module-level code handles the initial flash,
  // and useTheme handles all subsequent changes.
  return <>{children}</>;
}
