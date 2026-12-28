// Robert can swap this for PostgreSQL using the same two async functions.
// Keep bounded, process-local data until the server exits. No roles or chat.
export function createMemoryMatches(limit = 100) {
  const matches = new Map();
  return {
    async saveMatch(summary) {
      if (!matches.has(summary.id)) {
        matches.set(summary.id, structuredClone(summary));
        if (matches.size > limit) matches.delete(matches.keys().next().value);
      }
      return summary.id;
    },
    async getMatch(id) {
      return structuredClone(matches.get(id));
    },
  };
}
