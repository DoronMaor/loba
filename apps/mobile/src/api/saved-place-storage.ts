const key = 'loba-local-saved-places-v1';

export const savedPlaceStorage = {
  async read() {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  },
  async write(value: string) {
    localStorage.setItem(key, value);
  },
};
