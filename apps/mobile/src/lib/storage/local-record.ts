// Fixed per-domain storage keys; never record coordinates, addresses, or raw payloads in logs.
export interface RecordStorage {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  preserve?(original: string): Promise<void>;
}
export function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
export async function readRecord<T>(storage: RecordStorage, initial: T, decode: (v: unknown) => { value: T; damaged: boolean }) {
  const raw = await storage.read(); // I/O errors aren't a signal to replace the file.
  if (raw === null) return { value: initial, preserve: async () => {} };
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { parsed = undefined; }
  if (record(parsed) && 'version' in parsed && parsed.version !== 1)
    throw new Error('This data requires a different app version.');
  const decoded = decode(parsed);
  return { value: decoded.value, preserve: async () => {
    if (!decoded.damaged) return;
    if (!storage.preserve) throw new Error('Cannot safely update damaged local data.');
    await storage.preserve(raw);
  }};
}
