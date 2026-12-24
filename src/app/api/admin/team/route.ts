import { randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import { adminGate } from "@/lib/admin";
import { writeAudit } from "@/lib/audit";
import {
  hashPassword,
  makeStartingPassword,
  refuseWrongPassword,
} from "@/lib/auth/admin-password";
import { clearLoginFailures } from "@/lib/auth/login-lockout";
import { isSameOriginRequest, revokeAllUserSessions } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const STAFF = { role: { in: ["ADMIN", "SUPER_ADMIN"] } } satisfies Prisma.UserWhereInput;

/** Admins whose latest password was given to them, and not yet changed by them. */
async function onStartingPassword(ids: string[]) {
  const logs = await prisma.auditLog.findMany({
    where: {
      entityId: { in: ids },
      action: { in: ["ADMIN_CREATE", "ADMIN_PASSWORD_RESET", "ADMIN_PASSWORD_CHANGE"] },
    },
    orderBy: { createdAt: "desc" },
    distinct: ["entityId"],
    select: { entityId: true, action: true },
  });
  return new Set(
    logs.filter((log) => log.action !== "ADMIN_PASSWORD_CHANGE").map((log) => log.entityId)
  );
}

/** The signed-in admin, plus every admin account when they are a super admin. */
export async function GET() {
  const { session, error } = await adminGate();
  if (error) return error;

  const isSuper = session!.role === "SUPER_ADMIN";
  const rows = await prisma.user.findMany({
    where: isSuper ? STAFF : { id: session!.userId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      isActive: true,
      lastLoginAt: true,
    },
  });
  const starting = await onStartingPassword(rows.map((row) => row.id));
  const admins = rows.map((row) => ({ ...row, startingPassword: starting.has(row.id) }));

  return privateJson({
    me: admins.find((admin) => admin.id === session!.userId),
    admins: isSuper ? admins : null,
  });
}

async function superAdminGate(req: Request) {
  if (!isSameOriginRequest(req, { allowTrustedCustomerSubdomains: false })) {
    return { error: privateJson({ error: "Forbidden" }, { status: 403 }) };
  }
  const { session, error } = await adminGate();
  if (error) return { error };
  if (session.role !== "SUPER_ADMIN") {
    return {
      error: privateJson({ error: "Only a super admin can manage admins" }, { status: 403 }),
    };
  }
  return { userId: session.userId };
}

/** Add an admin. The starting password is in this response and nowhere else. */
export async function POST(req: Request) {
  const { userId, error } = await superAdminGate(req);
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim().replace(/\s+/g, " ");
  const username = String(body.username || "").trim().toLowerCase();
  const role = body.role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "ADMIN";

  if (name.length < 2 || name.length > 80) {
    return privateJson({ error: "Enter their name.", field: "name" }, { status: 400 });
  }
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) {
    return privateJson(
      { error: "Use 3 to 32 letters, numbers, dots or dashes.", field: "username" },
      { status: 400 }
    );
  }
  const refusal = await refuseWrongPassword(userId, String(body.currentPassword || ""));
  if (refusal) return refusal;

  const taken = () =>
    privateJson({ error: "That username is taken.", field: "username" }, { status: 409 });
  // Sign-in ignores capitals, so the check must too.
  const clash = await prisma.user.findFirst({
    where: { username: { equals: username, mode: "insensitive" } },
    select: { id: true },
  });
  if (clash) return taken();

  const password = makeStartingPassword();
  const tag = randomBytes(6).toString("hex");
  try {
    const admin = await prisma.user.create({
      data: {
        name,
        username,
        role,
        passwordHash: await hashPassword(password),
        // Staff have no phone. This can never match a real number at customer sign-in.
        phone: `staff-${tag}`,
        phoneLocal: "Staff",
        referralCode: `STAFF${tag.toUpperCase()}`,
      },
      select: { id: true },
    });
    await writeAudit({
      actorId: userId,
      action: "ADMIN_CREATE",
      entityType: "User",
      entityId: admin.id,
      ip: getClientIp(req),
      after: { name, username, role },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return taken();
    throw err;
  }
  return privateJson({ username, password });
}

/** Give another admin a new starting password. They are signed out everywhere. */
export async function PATCH(req: Request) {
  const { userId, error } = await superAdminGate(req);
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (id === userId) {
    return privateJson({ error: "Change your own password above." }, { status: 400 });
  }
  const target = await prisma.user.findFirst({
    where: { id, ...STAFF },
    select: { id: true, username: true },
  });
  if (!target?.username) return privateJson({ error: "Admin not found" }, { status: 404 });

  const refusal = await refuseWrongPassword(userId, String(body.currentPassword || ""));
  if (refusal) return refusal;

  const password = makeStartingPassword();
  await prisma.user.update({
    where: { id: target.id },
    data: { passwordHash: await hashPassword(password) },
  });
  await revokeAllUserSessions(target.id);
  await clearLoginFailures("admin", target.username.toLowerCase());
  await writeAudit({
    actorId: userId,
    action: "ADMIN_PASSWORD_RESET",
    entityType: "User",
    entityId: target.id,
    ip: getClientIp(req),
  });
  return privateJson({ username: target.username, password });
}
