/**
 * SyncMates — k6 Smoke Test (fixed for new Supabase sb_publishable_ key format)
 *
 * Usage:
 *   k6 run --vus 10 --duration 30s \
 *     --env SUPABASE_URL=https://dsvefhbweawxkgcgzcae.supabase.co \
 *     --env SUPABASE_ANON_KEY=sb_publishable_-vIYeLZ2R9LbGrfnV71wLQ_oMMxXS7- \
 *     --env TEST_JWT=eyJ... \
 *     --env TEST_EVENT_ID=32afd08c-c8bf-495e-9e6b-64bcb0b2cd7f \
 *     load-tests/k6-smoke.js
 */

import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

// ── Custom metrics ────────────────────────────────────────────────────────────
const errorRate      = new Rate("errors");
const eventListDur   = new Trend("event_list_duration");
const notifDur       = new Trend("notification_duration");
const rsvpDur        = new Trend("rsvp_duration");
const aiDur          = new Trend("ai_assistant_duration");
const rateLimitHits  = new Counter("rate_limit_429s");

// ── Config ────────────────────────────────────────────────────────────────────
const BASE = __ENV.SUPABASE_URL || "https://dsvefhbweawxkgcgzcae.supabase.co";
const ANON = __ENV.SUPABASE_ANON_KEY || "";
const JWT  = __ENV.TEST_JWT || "";
const REST = `${BASE}/rest/v1`;
const EF   = `${BASE}/functions/v1`;
const TEST_EVENT_ID = __ENV.TEST_EVENT_ID || "00000000-0000-0000-0000-000000000001";

// New Supabase publishable keys (sb_publishable_*) use Authorization Bearer.
// Legacy keys (eyJ*) use the apikey header. Support both.
function makeHeaders(useJwt) {
  const token = useJwt && JWT ? JWT : ANON;
  if (ANON.startsWith("eyJ")) {
    // Legacy key format
    return {
      "apikey":        ANON,
      "Authorization": `Bearer ${token}`,
      "Content-Type":  "application/json",
      "Prefer":        "return=representation",
    };
  }
  // New publishable key format — only Authorization header needed
  return {
    "Authorization": `Bearer ${token}`,
    "Content-Type":  "application/json",
    "Prefer":        "return=representation",
  };
}

// ── Thresholds (smoke test — relaxed) ────────────────────────────────────────
export const options = {
  vus:      10,
  duration: "30s",
  thresholds: {
    errors:                ["rate<0.05"],        // <5% errors
    event_list_duration:   ["p(95)<2000"],       // p95 under 2s
    notification_duration: ["p(95)<2000"],
    rsvp_duration:         ["p(95)<2000"],
    ai_assistant_duration: ["p(95)<10000"],      // AI can be slow
    http_req_duration:     ["p(99)<5000"],
  },
};

// ── Scenario picker ───────────────────────────────────────────────────────────
function pickScenario() {
  const r = Math.random();
  if (r < 0.50) return "eventList";
  if (r < 0.70) return "notifications";
  if (r < 0.85) return "rsvp";
  if (r < 0.95) return "eventDetail";
  return "aiAssistant";
}

export default function () {
  const scenario = pickScenario();
  switch (scenario) {
    case "eventList":     runEventList();     break;
    case "notifications": runNotifications(); break;
    case "rsvp":          runRsvp();          break;
    case "eventDetail":   runEventDetail();   break;
    case "aiAssistant":   runAiAssistant();   break;
  }
  sleep(0.5 + Math.random() * 2.5);
}

// ── Scenarios ─────────────────────────────────────────────────────────────────

function runEventList() {
  const start = Date.now();
  const res = http.get(
    `${REST}/events?select=id,title,event_date,event_time,creator_id&order=event_date.asc&limit=20`,
    { headers: makeHeaders(true), tags: { name: "event_list" } }
  );
  eventListDur.add(Date.now() - start);

  if (res.status !== 200) {
    console.log(`event_list status=${res.status} body=${res.body.substring(0, 200)}`);
  }

  const ok = check(res, {
    "event list 200":    (r) => r.status === 200,
    "event list is arr": (r) => { try { return Array.isArray(JSON.parse(r.body)); } catch(e) { return false; } },
  });
  errorRate.add(!ok);
  if (res.status === 429) rateLimitHits.add(1);
}

function runNotifications() {
  const start = Date.now();
  const res = http.get(
    `${REST}/notifications?select=id,title,body,read,created_at&order=created_at.desc&limit=30`,
    { headers: makeHeaders(true), tags: { name: "notifications" } }
  );
  notifDur.add(Date.now() - start);

  if (res.status !== 200) {
    console.log(`notifications status=${res.status} body=${res.body.substring(0, 200)}`);
  }

  const ok = check(res, { "notifications 200": (r) => r.status === 200 });
  errorRate.add(!ok);
  if (res.status === 429) rateLimitHits.add(1);
}

function runRsvp() {
  const responses = ["yes", "no", "maybe"];
  const response  = responses[Math.floor(Math.random() * responses.length)];
  const start = Date.now();
  const res = http.patch(
    `${REST}/event_responses?event_id=eq.${TEST_EVENT_ID}`,
    JSON.stringify({ response }),
    { headers: makeHeaders(true), tags: { name: "rsvp" } }
  );
  rsvpDur.add(Date.now() - start);

  if (![200, 204, 429].includes(res.status)) {
    console.log(`rsvp status=${res.status} body=${res.body.substring(0, 200)}`);
  }

  const ok = check(res, { "rsvp 200/204/429": (r) => [200, 204, 429].includes(r.status) });
  errorRate.add(res.status >= 500);
  if (res.status === 429) rateLimitHits.add(1);
}

function runEventDetail() {
  const res = http.get(
    `${REST}/events?id=eq.${TEST_EVENT_ID}&select=*`,
    { headers: makeHeaders(true), tags: { name: "event_detail" } }
  );

  if (res.status !== 200) {
    console.log(`event_detail status=${res.status} body=${res.body.substring(0, 200)}`);
  }

  check(res, { "event detail 200": (r) => r.status === 200 });
  errorRate.add(res.status >= 500);
}

function runAiAssistant() {
  if (!JWT) return;
  const start = Date.now();
  const res = http.post(
    `${EF}/ai-event-assistant`,
    JSON.stringify({ action: "chat", message: "What events do I have coming up?" }),
    { headers: makeHeaders(true), tags: { name: "ai_assistant" }, timeout: "15s" }
  );
  aiDur.add(Date.now() - start);

  if (![200, 429].includes(res.status)) {
    console.log(`ai_assistant status=${res.status} body=${res.body.substring(0, 300)}`);
  }

  check(res, { "ai assistant 200/429": (r) => [200, 429].includes(r.status) });
  errorRate.add(res.status >= 500);
  if (res.status === 429) rateLimitHits.add(1);
}
