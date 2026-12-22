// Never place coordinates in a URL or persist them to storage.
let next = 0;
const fixes = new Map<string, [number, number]>();
export function rememberFix(point: [number, number]) {
  const key = String(++next);
  fixes.set(key, [...point]);
  if (fixes.size > 8) fixes.delete(fixes.keys().next().value!);
  return key;
}
export const readFix = (key?: string) => key ? fixes.get(key) : undefined;
