import { after } from "next/server";

/**
 * Runs `task` once the reply is on its way, so nobody waits for it. Returns false when
 * there is no reply to wait for (scripts and tests), and then does nothing.
 */
export function afterResponse(task: () => Promise<unknown>): boolean {
  try {
    after(async () => {
      try {
        await task();
      } catch (error) {
        console.error("[after-response]", error);
      }
    });
    return true;
  } catch {
    return false;
  }
}
