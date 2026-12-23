// The catalog is case-insensitive and treats whitespace as a term separator.
// Use the same identity for matching and query-cache keys, not for display.
export function catalogSearchTerm(query: string): string {
  return query.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

// Rebuild once per catalog revision. Keep source order and identities.
export function createCatalogIndex<T extends { id: string }>(records: readonly T[], fields: (record: T) => readonly string[]) {
  const byId = new Map(records.map(record => [record.id, record]));
  // Directory and recent-item lookups only need IDs. Build text on the first real query.
  let entries: { record: T; text: string }[] | undefined;
  return {
    byId,
    search(query: string) {
      const filter = catalogSearchTerm(query);
      if (!filter) return [];
      const terms = filter.split(' ');
      entries ??= records.map(record => ({ record, text: fields(record).join(' ').toLocaleLowerCase() }));
      const matches: T[] = [];
      for (const { record, text } of entries) {
        if (terms.every(term => text.includes(term))) matches.push(record);
      }
      return matches;
    },
  };
}
