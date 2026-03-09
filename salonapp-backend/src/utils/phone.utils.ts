/**
 * Normalizes a Polish phone number to the format +48XXXXXXXXX.
 *
 * Examples:
 *   "+48 601 234 567"  →  "+48601234567"
 *   "601234567"        →  "+48601234567"
 *   "0601234567"       →  "+48601234567"
 *   "48601234567"      →  "+48601234567"
 */
export function normalizePhone(phone: string): string {
  // 1. Remove everything except digits and "+"
  let cleaned = phone.replace(/[^\d+]/g, '');

  // 2. If starts with "0" → replace with "+48"
  if (cleaned.startsWith('0')) {
    cleaned = '+48' + cleaned.slice(1);
  }

  // 3. If 9 digits without prefix → add "+48"
  if (/^\d{9}$/.test(cleaned)) {
    cleaned = '+48' + cleaned;
  }

  // 4. If starts with "48" (without "+") → add "+"
  if (/^48\d{9}$/.test(cleaned)) {
    cleaned = '+' + cleaned;
  }

  return cleaned;
}
