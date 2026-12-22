// Rebuild once per catalog revision. Keep source order and identities.
export function createCatalogIndex<T extends { id: string }>(records: readonly T[], fields: (record: T) => readonly string[]) {
  const byId = new Map(records.map(record => [record.id, record]));
  const entries = records.map(record => ({ record, text: fields(record).join(' ').toLocaleLowerCase() }));
  return {
    byId,
    search(query: string) {
      const filter = query.trim().toLocaleLowerCase();
      if (!filter) return [];
      const terms = filter.split(/\s+/);
      return entries.filter(({ text }) => terms.every(term => text.includes(term))).map(({ record }) => record);
    },
  };
}
