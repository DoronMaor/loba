async function profileFile() {
  const { File, Paths } = await import('expo-file-system');
  return new File(Paths.document, 'loba-profile-v1.json');
}

export const profileStorage = {
  async read() {
    const file = await profileFile();
    return file.exists ? file.text() : null;
  },
  async write(value: string) {
    const file = await profileFile();
    if (!file.exists) file.create();
    file.write(value);
  },
};
