import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Web Push using the VAPID keys stored as Edge Function secrets
// Required secrets: VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT
// Optional body shape: { user_id, title, body, url }
// Or: { event_id } → looks up all participants and pushes to all of them

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ---- VAPID JWT helpers (pure Deno, no npm) ----

function base64urlEncode(data: Uint8Array): string {
  return btoa(String.fromCharCode(...data))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");
}

function base64urlDecode(str: string): Uint8Array {
  const padded = str + "===".slice((str.length + 3) % 4);
  const b = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

async function buildVapidJwt(
  audience: string,
  subject: string,
  privateKeyBase64url: string
): Promise<string> {
  const header = { typ: "JWT", alg: "ES256" };
  const now = Math.floor(Date.now() / 1000);
  const payload = { aud: audience, exp: now + 43200, sub: subject };

  const enc = new TextEncoder();
  const headerB64 = base64urlEncode(enc.encode(JSON.stringify(header)));
  const payloadB64 = base64urlEncode(enc.encode(JSON.stringify(payload)));
  const signingInput = `${headerB64}.${payloadB64}`;

  const rawKey = base64urlDecode(privateKeyBase64url);
  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    rawKey,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    cryptoKey,
    enc.encode(signingInput)
  );
  return `${signingInput}.${base64urlEncode(new Uint8Array(sig))}`;
}

async function sendWebPush(
  endpoint: string,
  p256dh: string,
  auth: string,
  payload: object,
  vapidPublicKey: string,
  vapidPrivateKey: string,
  vapidSubject: string
): Promise<boolean> {
  const url = new URL(endpoint);
  const audience = `${url.protocol}//${url.host}`;
  const jwt = await buildVapidJwt(audience, vapidSubject, vapidPrivateKey);

  const body = JSON.stringify(payload);
  const enc = new TextEncoder();

  // Encrypt payload using Web Push Encryption (RFC 8291)
  // We generate a local ECDH key pair and do the AES-128-GCM encryption
  const localKeys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveKey", "deriveBits"]
  );

  const localPublicRaw = new Uint8Array(
    await crypto.subtle.exportKey("raw", localKeys.publicKey)
  );

  const remotePublicRaw = base64urlDecode(p256dh);
  const authSecret = base64urlDecode(auth);
  const salt = crypto.getRandomValues(new Uint8Array(16));

  const remotePublicKey = await crypto.subtle.importKey(
    "raw",
    remotePublicRaw,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );

  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: remotePublicKey },
      localKeys.privateKey,
      256
    )
  );

  // HKDF PRK from auth
  const prkHmac = await crypto.subtle.importKey("raw", authSecret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const prkInfo = enc.encode(`WebPush: info\0${String.fromCharCode(...remotePublicRaw)}${String.fromCharCode(...localPublicRaw)}`);
  const prk = new Uint8Array(await crypto.subtle.sign("HMAC", prkHmac, concat(sharedSecret, prkInfo)));

  // CEK & nonce
  const cekHmac = await crypto.subtle.importKey("raw", prk, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const cekInfo = enc.encode("Content-Encoding: aesgcm\0");
  const nonceInfo = enc.encode("Content-Encoding: nonce\0");
  const contextPart = concat(salt, new Uint8Array([0, 65]), localPublicRaw, new Uint8Array([0, 65]), remotePublicRaw);

  const cekFull = new Uint8Array(await crypto.subtle.sign("HMAC", cekHmac, concat(cekInfo, contextPart)));
  const cek = cekFull.slice(0, 16);
  const nonceFull = new Uint8Array(await crypto.subtle.sign("HMAC", cekHmac, concat(nonceInfo, contextPart)));
  const nonce = nonceFull.slice(0, 12);

  // Encrypt
  const aesKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const plaintext = enc.encode(body);
  const padded = concat(new Uint8Array(2), plaintext); // 2-byte pad length prefix = 0
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, padded));

  const encBody = concat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([65]), localPublicRaw, ciphertext);

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${jwt},k=${vapidPublicKey}`,
      "Content-Type": "application/octet-stream",
      "Content-Encoding": "aesgcm",
      Encryption: `salt=${base64urlEncode(salt)}`,
      "Crypto-Key": `dh=${base64urlEncode(localPublicRaw)};p256ecdsa=${vapidPublicKey}`,
      TTL: "86400",
    },
    body: encBody,
  });

  if (!res.ok) {
    const text = await res.text();
    console.error(`Push failed ${res.status}:`, text);
  }
  return res.ok;
}

function concat(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) { out.set(a, offset); offset += a.length; }
  return out;
}

// ---- Main handler ----

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY") || "";
  const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY") || "";
  const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") || "mailto:hello@syncmates.in";

  if (!VAPID_PRIVATE_KEY) {
    return new Response(JSON.stringify({ error: "VAPID keys not configured" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const body = await req.json() as {
    user_id?: string;
    event_id?: string;
    title: string;
    body: string;
    url?: string;
  };

  // Collect target user IDs
  let userIds: string[] = [];

  if (body.user_id) {
    userIds = [body.user_id];
  } else if (body.event_id) {
    // Push to creator + all participants
    const { data: event } = await supabase
      .from("events")
      .select("creator_id")
      .eq("id", body.event_id)
      .single();

    const { data: participants } = await supabase
      .from("event_participants")
      .select("user_id")
      .eq("event_id", body.event_id);

    const ids = new Set<string>();
    if (event?.creator_id) ids.add(event.creator_id);
    participants?.forEach((p: any) => ids.add(p.user_id));
    userIds = [...ids];
  }

  if (userIds.length === 0) {
    return new Response(JSON.stringify({ sent: 0 }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Fetch subscriptions for those users
  const { data: subs } = await supabase
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .in("user_id", userIds);

  if (!subs || subs.length === 0) {
    return new Response(JSON.stringify({ sent: 0, reason: "no subscriptions" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const payload = {
    title: body.title,
    body: body.body,
    url: body.url || "/dashboard",
  };

  let sent = 0;
  await Promise.all(
    subs.map(async (sub: any) => {
      const ok = await sendWebPush(
        sub.endpoint, sub.p256dh, sub.auth,
        payload,
        VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
      );
      if (ok) sent++;
    })
  );

  return new Response(JSON.stringify({ sent, total: subs.length }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
