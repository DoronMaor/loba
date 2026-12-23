async function savedPlaceFile() {
  // Expo FileSystem is already bundled and autolinked. Keep loading optional
  // so an older preview with no native module can still use session state.
  const { File, Paths } = await import('expo-file-system');
  return new File(Paths.document, 'loba-local-saved-places-v1.json');
}

export const savedPlaceStorage = {
  async read() {
    const file = await savedPlaceFile();
    return file.exists ? file.text() : null;
  },
  async write(value: string) {
    const file = await savedPlaceFile();
    if (!file.exists) file.create();
    file.write(value);
  },
};
