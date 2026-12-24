import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "crypto";

const ALGO = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
// Deliberately unchanged: a new value would orphan already-encrypted rows.
const SALT = "datagrid:identity-vault:v1";
const INFO = "aes-256-gcm";
const VERSION_PREFIX = "v1";

function deriveVaultKey(): Buffer {
  const raw =
    (process.env.IDENTITY_VAULT_SECRET || process.env.SESSION_SECRET || "").trim();
  if (!raw || raw.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("IDENTITY_VAULT_SECRET or SESSION_SECRET is required");
    }
    return Buffer.from(
      hkdfSync(
        "sha256",
        // Unchanged for the same reason as SALT (dev key material).
        "datagrid-local-dev-identity-vault-key-only",
        SALT,
        INFO,
        32
      )
    );
  }
  return Buffer.from(hkdfSync("sha256", raw, SALT, INFO, 32));
}

/**
 * Encrypt a JSON-serializable identity slip payload with AES-256-GCM.
 * Format: v1:<iv_b64>:<authTag_b64>:<ciphertext_b64>
 */
export function encryptIdentityRecord(payload: unknown): string {
  const key = deriveVaultKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGO, key, iv, { authTagLength: TAG_BYTES });
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    VERSION_PREFIX,
    iv.toString("base64"),
    tag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

/**
 * Decrypt an AES-256-GCM identity slip payload stored in IdentityRetrieval.
 */
export function decryptIdentityRecord<T = Record<string, unknown>>(
  encoded: string
): T | null {
  try {
    const parts = encoded.split(":");
    if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) return null;
    const iv = Buffer.from(parts[1], "base64");
    const tag = Buffer.from(parts[2], "base64");
    const ciphertext = Buffer.from(parts[3], "base64");
    if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) return null;

    const key = deriveVaultKey();
    const decipher = createDecipheriv(ALGO, key, iv, {
      authTagLength: TAG_BYTES,
    });
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return JSON.parse(decrypted.toString("utf8")) as T;
  } catch {
    return null;
  }
}
