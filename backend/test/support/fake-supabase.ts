/**
 * Faux client Supabase pour les tests e2e : enregistre chaque requête
 * (table, opération, colonnes, filtres, données) et renvoie la réponse
 * fournie par `resolve`. Ne couvre que les méthodes du constructeur de
 * requêtes utilisées par l'application.
 */
export interface RecordedQuery {
  schema: string;
  table: string;
  op: 'select' | 'insert' | 'update' | 'upsert';
  columns?: string;
  filters: [string, string, unknown][];
  order: [string, boolean][];
  range?: [number, number];
  payload?: Record<string, unknown>;
  onConflict?: string;
  count?: boolean;
  /** 'maybe' : maybeSingle() ; 'one' : single() ; absent : liste. */
  single?: 'maybe' | 'one';
}

export interface FakeResult {
  data: unknown;
  error: unknown;
  count?: number | null;
}

export type Resolver = (query: RecordedQuery) => FakeResult;

export function createFakeSupabase(resolve: Resolver) {
  const queries: RecordedQuery[] = [];

  function builder(schema: string, table: string) {
    const query: RecordedQuery = { schema, table, op: 'select', filters: [], order: [] };
    queries.push(query);
    const settle = () => Promise.resolve(resolve(query));
    const chain = {
      select(columns: string, options?: { count?: string }) {
        query.columns = columns;
        if (options?.count) query.count = true;
        return chain;
      },
      insert(payload: Record<string, unknown>) {
        query.op = 'insert';
        query.payload = payload;
        return chain;
      },
      update(payload: Record<string, unknown>) {
        query.op = 'update';
        query.payload = payload;
        return chain;
      },
      upsert(payload: Record<string, unknown>, options?: { onConflict?: string }) {
        query.op = 'upsert';
        query.payload = payload;
        query.onConflict = options?.onConflict;
        return chain;
      },
      eq(column: string, value: unknown) {
        query.filters.push(['eq', column, value]);
        return chain;
      },
      lte(column: string, value: unknown) {
        query.filters.push(['lte', column, value]);
        return chain;
      },
      not(column: string, operator: string, value: unknown) {
        query.filters.push([`not.${operator}`, column, value]);
        return chain;
      },
      order(column: string, options?: { ascending?: boolean }) {
        query.order.push([column, options?.ascending !== false]);
        return chain;
      },
      range(from: number, to: number) {
        query.range = [from, to];
        return chain;
      },
      returns() {
        return chain;
      },
      maybeSingle() {
        query.single = 'maybe';
        return settle();
      },
      single() {
        query.single = 'one';
        return settle();
      },
      // Le vrai constructeur de requêtes Supabase est « thenable » : on l'imite.
      // oxlint-disable-next-line unicorn/no-thenable
      then<T>(onFulfilled: (value: FakeResult) => T, onRejected?: (e: unknown) => T) {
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
