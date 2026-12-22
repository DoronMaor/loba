export function preserveRecord(key: string, value: string) {
  const backup = key + '-recovery';
  const previous = localStorage.getItem(backup);
  if (previous !== null && previous !== value) throw new Error('An earlier recovery copy already exists.');
  localStorage.setItem(backup, value);
}
