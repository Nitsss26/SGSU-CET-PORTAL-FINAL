import "server-only";
import crypto from "node:crypto";
import { env } from "./env";

/**
 * Administrator passwords for the super admin. Stored encrypted (AES-256-GCM, key derived from AUTH_SECRET), so a
 * database copy alone does not reveal them; the super admin reads them on the portal. Login still uses the bcrypt hash.
 */
function key() {
  return crypto.createHash("sha256").update(`${env.authSecret}:admin-password-vault:v1`).digest();
}

export function sealPassword(plain: string) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1.${iv.toString("base64")}.${c.getAuthTag().toString("base64")}.${body.toString("base64")}`;
}

export function openPassword(sealed: string | null | undefined): string | null {
  if (!sealed) return null;
  try {
    const [v, iv, tag, body] = sealed.split(".");
    if (v !== "v1") return null;
    const d = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(body, "base64")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Readable generated password, e.g. Sgsu@4821Kq. */
export function generateAdminPassword() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz";
  const n = crypto.randomInt(1000, 9999);
  const l = Array.from(crypto.randomBytes(3), (b) => letters[b % letters.length]).join("");
  return `Sgsu@${n}${l}`;
}
