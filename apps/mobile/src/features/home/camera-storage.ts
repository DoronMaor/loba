const key = 'loba:last-map-camera:v1';
export const cameraStorage = {
  read: () => localStorage.getItem(key),
  write: (value: string) => localStorage.setItem(key, value),
  clear: () => localStorage.removeItem(key),
};
