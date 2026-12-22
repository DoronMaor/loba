const key = 'loba-generated-ride-history-v1';
export const journeyHistoryStorage = {
  read: async (): Promise<string | null> => typeof localStorage === 'undefined' ? null : localStorage.getItem(key),
  write: async (value: string) => { if (typeof localStorage !== 'undefined') localStorage.setItem(key, value); },
};
