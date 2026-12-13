/**
 * DataGrid realtime WebSocket gateway
 * -----------------------------------
 * Deploy on Fly.io or Railway (long-lived process).
 *
 * Clients:  wss://host/?auth=1  -> send { type: "auth", channel, ticket }
 *           wss://host/?channel=public:grid (open public channel)
 * Publish:  POST /publish  { channel, event, persisted?, seq? }  header x-realtime-secret
 * Health:   GET /health
 *
 * Events mirror into Upstash Redis so Vercel SSE and multi-node gateways stay in sync.
 */
import http from "node:http";
import { createHmac, timingSafeEqual } from "node:crypto";
import { WebSocketServer } from "ws";
import { Redis } from "@upstash/redis";

const PORT = Number(process.env.PORT || 8080);
// Dedicated secrets — never fall back to CRON_SECRET.
const PUBLISH_SECRET = (
  process.env.REALTIME_WS_PUBLISH_SECRET ||
  process.env.REALTIME_WS_SECRET ||
  ""
).trim();
const TICKET_SECRET = (
  process.env.REALTIME_WS_TICKET_SECRET ||
  process.env.REALTIME_WS_SECRET ||
  ""
).trim();
const POLL_MS = Math.max(Number(process.env.REDIS_POLL_MS || 1500) || 1500, 500);
const MAX_BODY_BYTES = 64 * 1024;
const MAX_WS_PAYLOAD = 16 * 1024;
const MAX_CLIENTS = Math.max(Number(process.env.MAX_WS_CLIENTS || 5000) || 5000, 100);
const AUTH_TIMEOUT_MS = 5000;
const MAX_TICKET_TTL_SEC = 330;
const PRIVATE_CHANNEL_RE = /^(?:user:[A-Za-z0-9_-]{4,64}|admin:ops)$/;

const redis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      })
    : null;

/** @type {Map<string, Set<import('ws').WebSocket>>} */
const rooms = new Map();
/** @type {Map<string, number>} */
const roomSeq = new Map();
let totalClients = 0;

function safeEqual(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function channelKey(channel) {
  return `rt:ch:${channel}`;
}

function isAllowedChannel(channel) {
  return channel === "public:grid" || PRIVATE_CHANNEL_RE.test(channel);
}

function verifyTicket(ticket, expectedChannel) {
  if (
    TICKET_SECRET.length < 16 ||
    typeof ticket !== "string" ||
    !ticket ||
    ticket.length > 512 ||
    !PRIVATE_CHANNEL_RE.test(expectedChannel)
  ) {
    return false;
  }
  const dot = ticket.indexOf(".");
  if (dot <= 0 || dot !== ticket.lastIndexOf(".")) return false;
  const payloadB64 = ticket.slice(0, dot);
  const sigB64 = ticket.slice(dot + 1);
  const expectedSig = createHmac("sha256", TICKET_SECRET)
    .update(payloadB64)
    .digest("base64url");

  if (!safeEqual(sigB64, expectedSig)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    );
    const nowSec = Math.floor(Date.now() / 1000);
    return (
      parsed.ch === expectedChannel &&
      typeof parsed.exp === "number" &&
      Number.isFinite(parsed.exp) &&
      parsed.exp > nowSec &&
      parsed.exp <= nowSec + MAX_TICKET_TTL_SEC
    );
  } catch {
    return false;
  }
}

function authorizeChannel(channel, ticket) {
  if (channel === "public:grid") return true;
  if (!PRIVATE_CHANNEL_RE.test(channel)) return false;
  return verifyTicket(ticket, channel);
}

function join(channel, ws) {
  if (!rooms.has(channel)) rooms.set(channel, new Set());
  rooms.get(channel).add(ws);
  ws._channel = channel;
}

function leave(ws) {
  const ch = ws._channel;
  if (!ch) return;
  ws._channel = null;
  const set = rooms.get(ch);
  if (set) {
    set.delete(ws);
    if (set.size === 0) {
      rooms.delete(ch);
      roomSeq.delete(ch);
    }
  }
}

function broadcast(channel, event) {
  const set = rooms.get(channel);
  if (!set?.size) return 0;
  const payload = JSON.stringify({ type: "event", data: event });
  let n = 0;
  for (const client of set) {
    if (client.readyState === 1) {
      client.send(payload);
      n++;
    }
  }
  return n;
}

async function persistToRedis(channel, event) {
  if (!redis) return null;
  try {
    const key = channelKey(channel);
    await redis.lpush(key, JSON.stringify(event));
    await redis.ltrim(key, 0, 99);
    await redis.expire(key, 3600);
    const seq = Number((await redis.incr(`rt:seq:${channel}`)) || 0);
    return seq;
  } catch (e) {
    console.warn("[redis] persist failed", e?.message || "unknown");
    return null;
  }
}

let polling = false;
async function pollRedis() {
  if (!redis || polling) return;
  polling = true;
  try {
    for (const channel of [...rooms.keys()]) {
      try {
        const seq = Number((await redis.get(`rt:seq:${channel}`)) || 0);
        const last = roomSeq.get(channel);
        if (last === undefined) {
          // Initialize sequence pointer without replaying stale history on room join
          roomSeq.set(channel, seq);
          continue;
        }
        if (seq <= last) continue;
        const delta = Math.min(seq - last, 20);
        roomSeq.set(channel, seq);
        const raw = await redis.lrange(channelKey(channel), 0, delta - 1);
        for (const item of (raw || []).reverse()) {
          const event = typeof item === "string" ? JSON.parse(item) : item;
          broadcast(channel, event);
        }
      } catch (e) {
        console.warn("[redis] poll", channel, e?.message || "unknown");
      }
    }
  } finally {
    polling = false;
  }
}

class PayloadTooLargeError extends Error {
  constructor() {
    super("Payload too large");
    this.statusCode = 413;
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    req.on("data", (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        settled = true;
        reject(new PayloadTooLargeError());
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url || "/", "http://localhost");
  } catch {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "bad request" }));
    return;
  }

  if (req.method === "GET" && url.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        ok: true,
        service: "datagrid-realtime-ws",
        rooms: rooms.size,
        clients: totalClients,
        redis: Boolean(redis),
        at: new Date().toISOString(),
      })
    );
    return;
  }

  if (req.method === "POST" && url.pathname === "/publish") {
    const hdr = String(req.headers["x-realtime-secret"] || "");
    if (PUBLISH_SECRET.length < 16 || !safeEqual(hdr, PUBLISH_SECRET)) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized" }));
      return;
    }
    try {
      const body = await readBody(req);
      const channel = typeof body.channel === "string" ? body.channel.trim() : "";
      if (!channel || !isAllowedChannel(channel)) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid channel" }));
        return;
      }
      const event =
        body.event && typeof body.event === "object"
          ? { ...body.event }
          : {
              type: typeof body.type === "string" ? body.type : "message",
              payload: body.payload,
              at: new Date().toISOString(),
            };
      if (!event.at) event.at = new Date().toISOString();

      let seq = typeof body.seq === "number" && Number.isFinite(body.seq) ? body.seq : null;
      if (!body.persisted) {
        seq = await persistToRedis(channel, event);
      }
      if (seq !== null && rooms.has(channel)) {
        const prev = roomSeq.get(channel) ?? 0;
        if (seq > prev) roomSeq.set(channel, seq);
      }

      const delivered = broadcast(channel, event);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, delivered }));
    } catch (e) {
      const status = e instanceof PayloadTooLargeError ? 413 : 400;
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          error: status === 413 ? "Payload too large" : "Bad request",
        })
      );
    }
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
});

const wss = new WebSocketServer({
  server,
  path: "/",
  maxPayload: MAX_WS_PAYLOAD,
});

wss.on("connection", (ws, req) => {
  if (totalClients >= MAX_CLIENTS) {
    ws.close(1013, "Server busy");
    return;
  }
  totalClients++;
  ws._isAlive = true;

  let authTimer = null;
  let cleaned = false;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (authTimer) {
      clearTimeout(authTimer);
      authTimer = null;
    }
    leave(ws);
    totalClients = Math.max(0, totalClients - 1);
  };

  ws.on("pong", () => {
    ws._isAlive = true;
  });

  let url;
  try {
    url = new URL(req.url || "/", "http://localhost");
  } catch {
    cleanup();
    ws.close(1008, "Invalid URL");
    return;
  }

  const wantsDeferredAuth = url.searchParams.get("auth") === "1";
  const initialChannel = url.searchParams.get("channel") || "";

  if (!wantsDeferredAuth) {
    const channel = initialChannel || "public:grid";
    const token = url.searchParams.get("token") || "";
    if (!authorizeChannel(channel, token)) {
      ws.send(
        JSON.stringify({
          type: "error",
          data: { message: "Unauthorized channel" },
        })
      );
      cleanup();
      ws.close(4401, "Unauthorized");
      return;
    }
    join(channel, ws);
    ws.send(
      JSON.stringify({
        type: "ready",
        data: {
          channel,
          transport: "websocket",
          redis: Boolean(redis),
          at: new Date().toISOString(),
        },
      })
    );
  } else {
    authTimer = setTimeout(() => {
      if (!ws._channel) {
        ws.send(
          JSON.stringify({
            type: "error",
            data: { message: "Auth timeout" },
          })
        );
        ws.close(4401, "Unauthorized");
      }
    }, AUTH_TIMEOUT_MS);
  }

  ws.on("message", (buf) => {
    try {
      const msg = JSON.parse(String(buf));
      if (!msg || typeof msg !== "object") return;

      if (msg.type === "ping") {
        ws._isAlive = true;
        ws.send(JSON.stringify({ type: "pong", data: { t: Date.now() } }));
        return;
      }

      if (msg.type === "auth" || msg.type === "subscribe") {
        const next = typeof msg.channel === "string" ? msg.channel.trim() : "";
        const ticket = typeof msg.ticket === "string" ? msg.ticket : typeof msg.token === "string" ? msg.token : "";
        if (!authorizeChannel(next, ticket)) {
          ws.send(
            JSON.stringify({
              type: "error",
              data: { message: "Unauthorized channel" },
            })
          );
          if (!ws._channel) {
            ws.close(4401, "Unauthorized");
          }
          return;
        }
        if (authTimer) {
          clearTimeout(authTimer);
          authTimer = null;
        }
        const switched = Boolean(ws._channel);
        leave(ws);
        join(next, ws);
        ws.send(
          JSON.stringify({
            type: "ready",
            data: {
              channel: next,
              switched,
              transport: "websocket",
              redis: Boolean(redis),
              at: new Date().toISOString(),
            },
          })
        );
      }
    } catch {
      /* ignore malformed frames */
    }
  });

  ws.on("close", cleanup);
  ws.on("error", cleanup);
});

setInterval(() => {
  for (const client of wss.clients) {
    if (!client._isAlive) {
      client.terminate();
      continue;
    }
    client._isAlive = false;
    try {
      client.ping();
      if (client.readyState === 1 && client._channel) {
        client.send(JSON.stringify({ type: "ping", data: { t: Date.now() } }));
      }
    } catch {
      client.terminate();
    }
  }
}, 25000);

if (redis) {
  setInterval(() => void pollRedis(), POLL_MS);
}

server.listen(PORT, "0.0.0.0", () => {
  console.log(
    `[datagrid-ws] listening on :${PORT} redis=${Boolean(redis)} publishAuth=${PUBLISH_SECRET.length >= 16} ticketAuth=${TICKET_SECRET.length >= 16}`
  );
});
