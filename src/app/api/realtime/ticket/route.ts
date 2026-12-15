import { adminGate } from "@/lib/admin";
import { isSameOriginRequest, requireUser } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";
import { adminChannel, publicChannel, userChannel } from "@/lib/realtime";
import {
  mintRealtimeTicket,
  REALTIME_TICKET_TTL_SEC,
} from "@/lib/realtime-ticket";

export const dynamic = "force-dynamic";

/**
 * POST /api/realtime/ticket
 * Issues a short-lived HMAC-signed channel ticket for the standalone WebSocket gateway.
 */
export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return privateJson({ error: "Forbidden" }, { status: 403 });
  }

  let requestedChannel = "";
  try {
    const body = (await req.json()) as { channel?: unknown };
    requestedChannel =
      typeof body?.channel === "string" ? body.channel.trim() : "";
  } catch {
    return privateJson({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!requestedChannel) {
    return privateJson({ error: "Channel required" }, { status: 400 });
  }

  if (requestedChannel === publicChannel()) {
    return privateJson({
      channel: publicChannel(),
      ticket: null,
      expiresInSec: 0,
    });
  }

  let resolvedChannel: string;

  if (requestedChannel === "me") {
    const session = await requireUser({ allowWithoutPin: true });
    if (!session?.userId) {
      return privateJson({ error: "Unauthorized" }, { status: 401 });
    }
    resolvedChannel = userChannel(session.userId);
  } else if (requestedChannel.startsWith("user:")) {
    const session = await requireUser({ allowWithoutPin: true });
    const targetId = requestedChannel.slice(5);
    if (!session?.userId || session.userId !== targetId) {
      return privateJson({ error: "Unauthorized" }, { status: 401 });
    }
    resolvedChannel = userChannel(session.userId);
  } else if (requestedChannel === adminChannel()) {
    if (!isSameOriginRequest(req, { allowTrustedCustomerSubdomains: false })) {
      return privateJson({ error: "Forbidden" }, { status: 403 });
    }
    const { error } = await adminGate();
    if (error) return error;
    resolvedChannel = adminChannel();
  } else {
    return privateJson({ error: "Invalid channel" }, { status: 400 });
  }

  const ticket = mintRealtimeTicket(resolvedChannel);
  if (!ticket) {
    return privateJson(
      { error: "WebSocket tickets are not configured" },
      { status: 503 }
    );
  }

  return privateJson({
    channel: resolvedChannel,
    ticket,
    expiresInSec: REALTIME_TICKET_TTL_SEC,
  });
}
