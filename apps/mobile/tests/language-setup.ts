// Existing screen assertions use the English preference.
jest.mock('../src/i18n/storage', () => ({
  readLanguage: () => 'en',
  preferenceFile: () => ({exists: true, write: jest.fn()}),
}));
