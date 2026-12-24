import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

/**
 * Does one thing at a time for a user, so that the same request sent twice at once sees what
 * the first one saved. Only waits for others that lock the user too, never for a purchase.
 */
export function withUserLocked<T>(
  userId: string,
  job: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
    return job(tx);
  });
}
