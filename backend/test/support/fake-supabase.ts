/**
 * Faux client Supabase pour les tests e2e : enregistre chaque requête
 * (table, opération, colonnes, filtres, données) et renvoie la réponse
 * fournie par `resolve`. Ne couvre que les méthodes du constructeur de
 * requêtes utilisées par l'application.
 */
export interface RecordedQuery {
  schema: string;
  table: string;
  op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' | 'rpc';
  columns?: string;
  filters: [string, string, unknown][];
  order: [string, boolean][];
  range?: [number, number];
  payload?: Record<string, unknown>;
  /** Insertion de plusieurs lignes en une requête (insert([...])). */
  rows?: Record<string, unknown>[];
  onConflict?: string;
  /** Filtres « in » : colonne → valeurs. */
  inFilters?: [string, unknown[]][];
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
      insert(payload: Record<string, unknown> | Record<string, unknown>[]) {
        query.op = 'insert';
        if (Array.isArray(payload)) query.rows = payload;
        else query.payload = payload;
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
      delete() {
        query.op = 'delete';
        return chain;
      },
      in(column: string, values: unknown[]) {
        (query.inFilters ??= []).push([column, values]);
        return chain;
      },
      eq(column: string, value: unknown) {
        query.filters.push(['eq', column, value]);
        return chain;
      },
      is(column: string, value: null) {
        query.filters.push(['is', column, value]);
        return chain;
      },
      lte(column: string, value: unknown) {
        query.filters.push(['lte', column, value]);
        return chain;
      },
      gte(column: string, value: unknown) {
        query.filters.push(['gte', column, value]);
        return chain;
      },
      ilike(column: string, pattern: string) {
        query.filters.push(['ilike', column, pattern]);
        return chain;
      },
      neq(column: string, value: unknown) {
        query.filters.push(['neq', column, value]);
        return chain;
      },
      limit(count: number) {
        query.range = [0, count - 1];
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

  const rpc = (schema: string) => (fn: string, params: Record<string, unknown> = {}) => {
    const query: RecordedQuery = { schema, table: fn, op: 'rpc', filters: [], order: [], payload: params };
    queries.push(query);
    const result = Promise.resolve().then(() => resolve(query));
    // Comme supabase-js : le résultat accepte .returns<T>() avant d'être attendu.
    return Object.assign(result, { returns: () => result });
  };

  const storage = new FakeStorage();
  const authAdmin = new FakeAuthAdmin();
  const client = {
    from: (table: string) => builder('public', table),
    schema: (schema: string) => ({ from: (table: string) => builder(schema, table), rpc: rpc(schema) }),
    rpc: rpc('public'),
    storage: { from: (bucket: string) => storage.bucket(bucket) },
    auth: { admin: authAdmin },
  };
  return { client, queries, storage, authAdmin };
}

/**
 * Faux Supabase Storage : fichiers en mémoire par bucket (« bucket/chemin »).
 * `failNext` force l'échec de la prochaine opération nommée (upload, move,
 * remove, signedUrl, signedUrls), pour tester les reprises de l'API.
 */
type StorageOp = 'upload' | 'move' | 'remove' | 'signedUrl' | 'signedUrls';

export class FakeStorage {
  readonly objects = new Map<string, { size: number; contentType?: string }>();
  readonly failNext = new Set<StorageOp>();

  constructor(private readonly baseUrl = 'https://projet-de-test.supabase.co') {}

  has(bucket: string, path: string): boolean {
    return this.objects.has(`${bucket}/${path}`);
  }

  private fail(op: StorageOp) {
    return this.failNext.delete(op) ? { data: null, error: { message: 'storage indisponible', statusCode: '500' } } : null;
  }

  bucket(bucket: string) {
    return {
      upload: (path: string, body: { length?: number; byteLength?: number }, options?: { contentType?: string; upsert?: boolean }) => {
        const failed = this.fail('upload');
        if (failed) return Promise.resolve(failed);
        const key = `${bucket}/${path}`;
        if (this.objects.has(key) && !options?.upsert) {
          return Promise.resolve({ data: null, error: { message: 'The resource already exists', statusCode: '409' } });
        }
        this.objects.set(key, { size: body.byteLength ?? body.length ?? 0, contentType: options?.contentType });
        return Promise.resolve({ data: { path }, error: null });
      },
      move: (from: string, to: string, options?: { destinationBucket?: string }) => {
        const failed = this.fail('move');
        if (failed) return Promise.resolve(failed);
        const source = `${bucket}/${from}`;
        const object = this.objects.get(source);
        if (!object) return Promise.resolve({ data: null, error: { message: 'Object not found', statusCode: '404' } });
        this.objects.delete(source);
        this.objects.set(`${options?.destinationBucket ?? bucket}/${to}`, object);
        return Promise.resolve({ data: { message: 'Successfully moved' }, error: null });
      },
      remove: (paths: string[]) => {
        const failed = this.fail('remove');
        if (failed) return Promise.resolve(failed);
        for (const path of paths) this.objects.delete(`${bucket}/${path}`);
        return Promise.resolve({ data: paths.map((name) => ({ name })), error: null });
      },
      createSignedUrl: (path: string, expiresIn: number) => {
        const failed = this.fail('signedUrl');
        if (failed) return Promise.resolve(failed);
        return Promise.resolve({
          data: { signedUrl: `${this.baseUrl}/storage/v1/object/sign/${bucket}/${path}?token=test&expires=${expiresIn}` },
          error: null,
        });
      },
      createSignedUrls: (paths: string[], expiresIn: number) => {
        const failed = this.fail('signedUrls');
        if (failed) return Promise.resolve(failed);
        return Promise.resolve({
          data: paths.map((path) => ({
            path,
            error: null,
            signedUrl: `${this.baseUrl}/storage/v1/object/sign/${bucket}/${path}?token=test&expires=${expiresIn}`,
          })),
          error: null,
        });
      },
      getPublicUrl: (path: string) => ({
        data: { publicUrl: `${this.baseUrl}/storage/v1/object/public/${bucket}/${path}` },
      }),
    };
  }
}

/**
 * Faux Supabase Auth (API d'administration, clé service_role) : invitations,
 * blocages et suppressions enregistrés. `onInvite` permet de créer le compte
 * dans la base en mémoire ; `failNext` force l'échec de la prochaine
 * opération ; `existing` simule une adresse déjà enregistrée (422).
 */
export class FakeAuthAdmin {
  readonly invites: { email: string; redirectTo?: string; id: string }[] = [];
  readonly updates: { id: string; attributes: Record<string, unknown> }[] = [];
  readonly deletes: string[] = [];
  readonly existing = new Set<string>();
  readonly failNext = new Set<'invite' | 'update' | 'delete' | 'listFactors' | 'deleteFactor'>();
  /** Facteurs MFA simulés, par identifiant d'utilisateur Supabase Auth. */
  readonly factors = new Map<string, { id: string; factor_type: string; status: string; created_at: string }[]>();
  readonly deletedFactors: { userId: string; id: string }[] = [];
  readonly mfa = {
    listFactors: ({ userId }: { userId: string }) =>
      Promise.resolve(
        this.failNext.delete('listFactors')
          ? { data: null, error: { status: 500, message: 'auth indisponible' } }
          : { data: { factors: [...(this.factors.get(userId) ?? [])] }, error: null },
      ),
    deleteFactor: ({ userId, id }: { userId: string; id: string }) => {
      if (this.failNext.delete('deleteFactor')) return Promise.resolve({ data: null, error: { status: 500, message: 'auth indisponible' } });
      this.factors.set(userId, (this.factors.get(userId) ?? []).filter((f) => f.id !== id));
      this.deletedFactors.push({ userId, id });
      return Promise.resolve({ data: { id }, error: null });
    },
  };
  onInvite?: (id: string, email: string) => void;
  private counter = 0;

  private fail(op: 'invite' | 'update' | 'delete') {
    return this.failNext.delete(op) ? { data: { user: null }, error: { status: 500, message: 'auth indisponible' } } : null;
  }

  inviteUserByEmail(email: string, options?: { redirectTo?: string }) {
    const failed = this.fail('invite');
    if (failed) return Promise.resolve(failed);
    if (this.existing.has(email)) {
      return Promise.resolve({ data: { user: null }, error: { status: 422, code: 'email_exists', message: 'already registered' } });
    }
    const id = `00000000-0000-4000-9000-${String(++this.counter).padStart(12, '0')}`;
    this.invites.push({ email, redirectTo: options?.redirectTo, id });
    this.onInvite?.(id, email);
    return Promise.resolve({ data: { user: { id, email } }, error: null });
  }

  updateUserById(id: string, attributes: Record<string, unknown>) {
    const failed = this.fail('update');
    if (failed) return Promise.resolve(failed);
    this.updates.push({ id, attributes });
    return Promise.resolve({ data: { user: { id } }, error: null });
  }

  deleteUser(id: string) {
    const failed = this.fail('delete');
    if (failed) return Promise.resolve({ data: null, error: failed.error });
    this.deletes.push(id);
    return Promise.resolve({ data: {}, error: null });
  }
}
