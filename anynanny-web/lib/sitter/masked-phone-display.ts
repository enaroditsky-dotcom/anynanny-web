/**
 * Accept a phone string that is already masked for display.
 * This module never reads, stores, or masks a full phone number.
 */
export function displayableMaskedPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text.length < 6 || text.length > 24) return null;
  if (!text.endsWith("***")) return null;
  if (!/^[\d+\-\s*]{6,24}$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  // A 10-digit Israeli mobile with its last three digits hidden leaves at most 7 digits.
  if (digits.length < 4 || digits.length > 7) return null;
  return text;
}
