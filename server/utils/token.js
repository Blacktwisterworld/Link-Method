// language: JavaScript (ESM), file: server/utils/token.js, runtime: Node.js 20
// 15-character hash generator — letters + numbers + symbols

import { customAlphabet } from 'nanoid';

// 26 lowercase + 26 uppercase + 10 digits + 6 symbols = 68 chars
// 15 length → 68^15 combinations ≈ 1.9 × 10^27 — almost impossible to guess
const ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!#$%&@';

const nanoid = customAlphabet(ALPHABET, 15);

/**
 * 15-char hash generate karo — unique ID har link ke liye.
 * URL-safe hai (sab chars URL me allowed).
 */
export function generateHash() {
  return nanoid();
}

/**
 * Short token — URL path ke liye (sirf alphanumeric, 12 chars).
 * Hash alag hota hai (display ke liye), token URL me jata hai.
 */
const urlSafeNanoid = customAlphabet('abcdefghijklmnopqrstuvwxyz0123456789', 12);

export function generateToken() {
  return urlSafeNanoid();
}

/**
 * Validate karo ki string valid hash format me hai ya nahi.
 */
export function isValidHash(str) {
  if (typeof str !== 'string') return false;
  if (str.length !== 15) return false;
  for (const ch of str) {
    if (!ALPHABET.includes(ch)) return false;
  }
  return true;
}
