/**
 * Faux client Supabase pour les tests e2e : enregistre les filtres appliqués
 * et renvoie la réponse fournie par `resolve`. Ne couvre que les méthodes du
 * constructeur de requêtes utilisées par l'application.
 */
export interface RecordedQuery {
  schema: string;
  table: string;
  columns?: string;
  filters: [string, string, unknown][];
}

export type Resolver = (query: RecordedQuery) => { data: unknown; error: unknown };

export function createFakeSupabase(resolve: Resolver) {
  const queries: RecordedQuery[] = [];

  function builder(schema: string, table: string) {
    const query: RecordedQuery = { schema, table, filters: [] };
    queries.push(query);
    const settle = () => Promise.resolve(resolve(query));
    const chain = {
      select(columns: string) {
        query.columns = columns;
        return chain;
      },
      eq(column: string, value: unknown) {
        query.filters.push(['eq', column, value]);
        return chain;
      },
      not(column: string, operator: string, value: unknown) {
        query.filters.push([`not.${operator}`, column, value]);
        return chain;
      },
      order() {
        return chain;
      },
      returns() {
        return chain;
      },
      maybeSingle: settle,
      // Le vrai constructeur de requêtes Supabase est « thenable » : on l'imite.
      // oxlint-disable-next-line unicorn/no-thenable
      then<T>(onFulfilled: (value: { data: unknown; error: unknown }) => T, onRejected?: (e: unknown) => T) {
        return settle().then(onFulfilled, onRejected);
      },
    };
    return chain;
  }

  const client = {
    from: (table: string) => builder('public', table),
    schema: (schema: string) => ({ from: (table: string) => builder(schema, table) }),
  };
  return { client, queries };
}
