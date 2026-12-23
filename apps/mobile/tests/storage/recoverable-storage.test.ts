import type { File as ExpoFile } from 'expo-file-system';
import { preserveRecord } from '../../src/lib/storage/record-backup';

it('creates an idempotent recovery copy and refuses to replace a different one', async () => {
  const original = { parentDirectory: 'documents', name: 'profile.json' } as unknown as ExpoFile;
  let contents = '';
  let exists = false;
  const backup = {
    get exists() { return exists; },
    text: async () => contents,
    create: () => { exists = true; },
    write: (value: string) => { contents = value; },
  };
  const createBackup = jest.fn(() => backup);

  await preserveRecord(original, 'original', createBackup);
  await preserveRecord(original, 'original', createBackup);
  expect(contents).toBe('original');
  await expect(preserveRecord(original, 'different', createBackup)).rejects.toThrow('earlier recovery');
  expect(createBackup).toHaveBeenCalledTimes(3);
});
