type RandomSource = {
  randomUUID?: () => string;
  getRandomValues?: (bytes: Uint8Array) => Uint8Array;
};

/** UUID version 4. Uses randomUUID when present, otherwise getRandomValues. */
export function createDemoSubmissionId(source: RandomSource | null = globalThis.crypto): string {
  if (source && typeof source.randomUUID === "function") {
    return source.randomUUID();
  }
  if (!source || typeof source.getRandomValues !== "function") {
    throw new Error("DEMO_SUBMISSION_ID_UNAVAILABLE");
  }
  const bytes = new Uint8Array(16);
  source.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
