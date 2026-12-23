jest.unmock('../src/i18n/storage');
let mockValue: string | undefined;
jest.mock('expo-file-system', () => ({
  Paths: {document: 'documents'},
  File: class {
    get exists() { return mockValue !== undefined; }
    create() { mockValue = ''; }
    write(value: string) { mockValue = value; }
    textSync() { return mockValue; }
  },
}));

import { readLanguage } from '../src/i18n/storage';
import { interfaceDirection, setLanguage, message } from '../src/i18n/interface-locale';

test('Hebrew defaults, saved choices and invalid preferences', () => {
  expect(interfaceDirection()).toBe('rtl');
  expect(message('profile')).toBe('פרופיל');
  setLanguage('en');
  expect(interfaceDirection()).toBe('ltr');
  expect(readLanguage()).toBe('en');
  setLanguage('he');
  expect(readLanguage()).toBe('he');
  mockValue = 'invalid';
  expect(readLanguage()).toBe('he');
});
