import "server-only";

import { randomInt } from "crypto";
import bcrypt from "bcryptjs";
import {
  clearLoginFailures,
  getLoginLockStatus,
  recordLoginFailure,
} from "@/lib/auth/login-lockout";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";

const HASH_ROUNDS = 10;
/** No look-alikes (0/O, 1/l/I), so it can be read out or typed. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";

export const hashPassword = (password: string) => bcrypt.hash(password, HASH_ROUNDS);

/** A starting password such as "aB3d-…", shown once to the person who made it. */
export function makeStartingPassword() {
  return Array.from({ length: 4 }, () =>
    Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")
  ).join("-");
}

/**
 * Asks a signed-in admin for their own password again before a sensitive change.
 * Returns the refusal to send, or null when it is right. Wrong tries lock it,
 * separately from sign-in.
 */
export async function refuseWrongPassword(userId: string, password: string) {
  const locked = (retryAfterSec = 0) =>
    privateJson(
      { error: `Too many wrong passwords. Try again in ${Math.ceil(retryAfterSec / 60)} minutes.` },
      { status: 429 }
    );

  const lock = await getLoginLockStatus("admin-confirm", userId);
  if (lock.locked) return locked(lock.retryAfterSec);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });
  const right =
    Boolean(user?.passwordHash) &&
    password.length <= 256 &&
    (await bcrypt.compare(password, user!.passwordHash!));
  if (right) {
    await clearLoginFailures("admin-confirm", userId);
    return null;
  }

  const fail = await recordLoginFailure("admin-confirm", userId);
  if (fail.locked) return locked(fail.retryAfterSec);
  return privateJson(
    { error: "That is not your current password.", field: "currentPassword" },
    { status: 403 }
  );
}
