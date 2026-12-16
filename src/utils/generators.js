import crypto from "node:crypto";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // avoids confusing 0/O and 1/I

/** Human-friendly booking code, e.g. CP-7K3X9A. */
export function generateBookingCode() {
  let code = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return `CP-${code}`;
}

/** Unique-looking transaction id, e.g. TXN-M9X2K1-A7F3. */
export function generateTransactionId() {
  const stamp = Date.now().toString(36).toUpperCase();
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `TXN-${stamp}-${suffix}`;
}

/** "Wedding Catering!" -> "wedding-catering" */
export function generateSlug(text = "") {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
