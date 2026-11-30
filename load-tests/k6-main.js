/**
 * SyncMates — k6 Load Test
 * ============================================================
 * Simulates realistic user behaviour against the Supabase REST
 * and Edge Function endpoints.
 *
 * Usage:
 *   k6 run --env SUPABASE_URL=https://xxx.supabase.co \
 *           --env SUPABASE_ANON_KEY=eyJ... \
 *           --env TEST_JWT=eyJ...           \  # a valid short-lived JWT
 *           load-tests/k6-main.js
 *
 * To target 10k VUs:
 *   k6 run --vus 10000 --duration 2m ... (quick soak)
 *   or use the stages defined below for a ramp-up scenario.
 *
 * Requirements:
 *   brew install k6   (macOS)
 *   docker run grafana/k6 run ...
 * ============================================================
 */

import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

// ── Custom metrics ────────────────────────────────────────────────────────────
const errorRate       = new Rate("errors");
const eventListDur    = new Trend("event_list_duration");
const notifDur        = new Trend("notification_duration");
const rsvpDur         = new Trend("rsvp_duration");
const aiAssistantDur  = new Trend("ai_assistant_duration");
const rateLimitHits   = new Counter("rate_limit_429s");

// ── Config ────────────────────────────────────────────────────────────────────
const BASE   = __ENV.SUPABASE_URL   || "https://your-project.supabase.co";
const ANON   = __ENV.SUPABASE_ANON_KEY || "your-anon-key";
const JWT    = __ENV.TEST_JWT        || ""; // must be a real JWT for auth'd endpoints
const EF_URL = `${BASE}/functions/v1`;
const REST   = `${BASE}/rest/v1`;

// Supabase new key format (sb_publishable_*) uses Authorization header
// Legacy format (eyJ*) used apikey header — both are supported here
const isLegacyKey = ANON.startsWith("eyJ");
const ANON_HEADERS = isLegacyKey
  ? { "apikey": ANON, "Content-Type": "application/json" }
  : { "Authorization": `Bearer ${ANON}`, "Content-Type": "application/json" };

const AUTH_HEADERS = isLegacyKey
  ? {
      "apikey":        ANON,
      "Authorization": `Bearer ${JWT}`,
      "Content-Type":  "application/json",
      "Prefer":        "return=representation",
    }
  : {
      "Authorization": `Bearer ${JWT || ANON}`,
      "Content-Type":  "application/json",
      "Prefer":        "return=representation",
    };

// ── Load profile ──────────────────────────────────────────────────────────────
// Ramp to 10k VUs over 5 min, hold for 10 min, ramp down
export const options = {
  stages: [
    { duration: "1m",  target: 500   },   // warm-up
    { duration: "2m",  target: 2000  },   // ramp
    { duration: "2m",  target: 5000  },   // ramp
    { duration: "2m",  target: 10000 },   // peak: 10k concurrent users
    { duration: "5m",  target: 10000 },   // soak at peak
    { duration: "2m",  target: 0     },   // ramp down
  ],

  // ── Pass/fail thresholds ──────────────────────────────────────────────────
  thresholds: {
    // Less than 1% of requests should fail
    errors:                       ["rate<0.01"],
    // Event list p95 under 500ms
    event_list_duration:          ["p(95)<500"],
    // Notifications p95 under 400ms
    notification_duration:        ["p(95)<400"],
    // RSVP p95 under 600ms
    rsvp_duration:                ["p(95)<600"],
    // AI assistant p95 under 8s (LLM latency is expected to be higher)
    ai_assistant_duration:        ["p(95)<8000"],
    // Overall http_req_duration p99 under 2s
    http_req_duration:            ["p(99)<2000"],
    // HTTP failure rate < 1%
    http_req_failed:              ["rate<0.01"],
  },
};

// ── Test data ─────────────────────────────────────────────────────────────────
// Use a stable test event ID that exists in the target environment.
// Override with --env TEST_EVENT_ID=...
const TEST_EVENT_ID = __ENV.TEST_EVENT_ID || "00000000-0000-0000-0000-000000000001";

// ── Scenario weights (probability) ────────────────────────────────────────────
// Rough real-world distribution of actions:
//   50% browse / read events
//   20% check notifications
//   15% RSVP to an event
//   10% view event detail
//    5% use AI assistant
function pickScenario() {
  const r = Math.random();
  if (r < 0.50) return "eventList";
  if (r < 0.70) return "notifications";
  if (r < 0.85) return "rsvp";
  if (r < 0.95) return "eventDetail";
  return "aiAssistant";
}

// ── Virtual user entry point ──────────────────────────────────────────────────
export default function () {
  const scenario = pickScenario();

  switch (scenario) {
    case "eventList":    runEventList();    break;
    case "notifications": runNotifications(); break;
    case "rsvp":         runRsvp();         break;
    case "eventDetail":  runEventDetail();  break;
    case "aiAssistant":  runAiAssistant();  break;
  }

  // Think time between actions (0.5–3s, simulates human interaction)
  sleep(0.5 + Math.random() * 2.5);
}

// ── Scenarios ─────────────────────────────────────────────────────────────────

function runEventList() {
  const start = Date.now();
  const res = http.get(
    `${REST}/events?select=id,title,event_date,event_time,creator_id&order=event_date.asc&limit=20`,
    { headers: AUTH_HEADERS, tags: { name: "event_list" } }
  );
  eventListDur.add(Date.now() - start);

  const ok = check(res, {
    "event list 200":    (r) => r.status === 200,
    "event list is arr": (r) => Array.isArray(JSON.parse(r.body || "[]")),
  });
  errorRate.add(!ok);
  if (res.status === 429) rateLimitHits.add(1);
}

function runNotifications() {
  const start = Date.now();
  const res = http.get(
    `${REST}/notifications?select=id,title,body,read,created_at&order=created_at.desc&limit=30`,
    { headers: AUTH_HEADERS, tags: { name: "notifications" } }
  );
  notifDur.add(Date.now() - start);

  const ok = check(res, {
    "notifications 200": (r) => r.status === 200,
  });
  errorRate.add(!ok);
  if (res.status === 429) rateLimitHits.add(1);
}

function runRsvp() {
  // PATCH event_responses — simulate a user changing their RSVP
  const responses = ["yes", "no", "maybe"];
  const response  = responses[Math.floor(Math.random() * responses.length)];

  const start = Date.now();
  const res = http.patch(
    `${REST}/event_responses?event_id=eq.${TEST_EVENT_ID}`,
    JSON.stringify({ response }),
    { headers: AUTH_HEADERS, tags: { name: "rsvp" } }
  );
  rsvpDur.add(Date.now() - start);

  const ok = check(res, {
    "rsvp 200/204/429": (r) => [200, 204, 429].includes(r.status),
  });
  // 429 from DB trigger is expected under load — not an error
  errorRate.add(res.status >= 500);
  if (res.status === 429) rateLimitHits.add(1);
}

function runEventDetail() {
  const res = http.get(
    `${REST}/events?id=eq.${TEST_EVENT_ID}&select=*`,
    { headers: AUTH_HEADERS, tags: { name: "event_detail" } }
  );

  check(res, {
    "event detail 200": (r) => r.status === 200,
  });
  errorRate.add(res.status >= 500);
}

function runAiAssistant() {
  // Only run AI scenario if JWT is configured (it requires auth)
  if (!JWT) return;

  const start = Date.now();
  const res = http.post(
    `${EF_URL}/ai-event-assistant`,
    JSON.stringify({
      action:  "chat",
      message: "What events do I have coming up?",
    }),
    { headers: AUTH_HEADERS, tags: { name: "ai_assistant" }, timeout: "15s" }
  );
  aiAssistantDur.add(Date.now() - start);

  check(res, {
    "ai assistant 200/429": (r) => [200, 429].includes(r.status),
  });
  errorRate.add(res.status >= 500);
  if (res.status === 429) rateLimitHits.add(1);
}
