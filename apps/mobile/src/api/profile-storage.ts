const key = 'loba-profile-v1';
export const profileStorage = {
  async read() { return typeof localStorage === 'undefined' ? null : localStorage.getItem(key); },
  async write(value: string) { localStorage.setItem(key, value); },
};
