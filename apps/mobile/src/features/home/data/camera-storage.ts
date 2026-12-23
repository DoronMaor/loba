// App-private, excluded from normal OS backup. If the OS purges it, show Israel.
function file() {
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  return new File(Paths.cache, 'loba-last-map-camera-v1.json');
}
export const cameraStorage = {
  read() { const f = file(); return f.exists ? f.textSync() : null; },
  write(value: string) { const f = file(); if (!f.exists) f.create(); f.write(value); },
  clear() { const f = file(); if (f.exists) f.delete(); },
};
