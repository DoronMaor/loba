export function recoverableStorage(key: string) {
  function preserve(value: string) {
    const backup = key + '-recovery';
    const previous = localStorage.getItem(backup);
    if (previous !== null && previous !== value) throw new Error('An earlier recovery copy already exists.');
    localStorage.setItem(backup, value);
  }
  return {
    async preserve(value: string) { preserve(value); },
    async read() { return typeof localStorage === 'undefined' ? null : localStorage.getItem(key); },
    async write(value: string) { localStorage.setItem(key, value); },
  };
}
