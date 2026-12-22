// The catalog is case-insensitive and treats whitespace as a term separator.
// Use the same identity for matching and query-cache keys, not for display.
export function catalogSearchTerm(query: string): string {
  return query.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

// Rebuild once per catalog revision. Keep source order and identities.
export function createCatalogIndex<T extends { id: string }>(records: readonly T[], fields: (record: T) => readonly string[]) {
  const byId = new Map(records.map(record => [record.id, record]));
  const entries = records.map(record => ({ record, text: fields(record).join(' ').toLocaleLowerCase() }));
  return {
    byId,
    search(query: string) {
      const filter = catalogSearchTerm(query);
      if (!filter) return [];
      const terms = filter.split(' ');
      return entries.filter(({ text }) => terms.every(term => text.includes(term))).map(({ record }) => record);
    },
  };
}
