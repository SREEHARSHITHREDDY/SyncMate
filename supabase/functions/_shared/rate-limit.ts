/**
 * Edge Function rate-limiter
 * Calls the check_rate_limit() Postgres function (SECURITY DEFINER).
 * Returns { allowed: true } or { allowed: false, response: Response }.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export interface RateLimitResult {
  allowed: boolean;
  response?: Response;
}

export async function checkRateLimit(
  userId: string,
  action: string,
  limit: number,
  window: "1 minute" | "1 hour" | "1 day" = "1 hour",
  corsHeaders: Record<string, string> = {}
): Promise<RateLimitResult> {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, // service role to bypass RLS on rate_limits
  );

  // We call the SECURITY DEFINER function but need to supply auth.uid() context.
  // Using service role + explicit user_id insert is equivalent.
  const windowStart = windowStartFor(window);

  const { data, error } = await supabase.rpc("check_rate_limit_for_user", {
    p_user_id: userId,
    p_action: action,
    p_limit: limit,
    p_window: window,
    p_window_start: windowStart,
  });

  if (error) {
    // If the function doesn't exist yet fall back to allow (safe-fail open)
    console.warn("[rate-limit] check failed, allowing request:", error.message);
    return { allowed: true };
  }

  if (!data) {
    return {
      allowed: false,
      response: new Response(
        JSON.stringify({ error: "Rate limit exceeded. Please try again later." }),
        { status: 429, headers: { "Content-Type": "application/json", ...corsHeaders } }
      ),
    };
  }

  return { allowed: true };
}

function windowStartFor(window: string): string {
  const now = new Date();
  if (window === "1 day") {
    now.setUTCHours(0, 0, 0, 0);
  } else if (window === "1 hour") {
    now.setUTCMinutes(0, 0, 0);
  } else {
    // 1 minute
    now.setUTCSeconds(0, 0);
  }
  return now.toISOString();
}
