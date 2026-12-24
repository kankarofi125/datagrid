/** Staff password rules, shared by the form and the server. */

export const PASSWORD_MIN = 12;
/** bcrypt ignores everything after 72 bytes. */
const PASSWORD_MAX_BYTES = 72;
const COMMON = ["password", "datagrid", "123456", "qwerty", "admin"];

/** What is wrong with a new password, or null when it is fine. */
export function passwordProblem(
  password: string,
  person: { username?: string | null; name?: string | null }
): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    return "Use a shorter password.";
  }
  if (new Set(password).size < 5) return "Use more different characters.";
  const lower = password.toLowerCase();
  const personal = [person.username || "", ...(person.name || "").split(/\s+/)]
    .map((part) => part.toLowerCase())
    .filter((part) => part.length >= 4);
  if (personal.some((part) => lower.includes(part))) return "Leave out your name and username.";
  if (COMMON.some((word) => lower.includes(word))) return "This is too easy to guess. Try a few unrelated words.";
  return null;
}
