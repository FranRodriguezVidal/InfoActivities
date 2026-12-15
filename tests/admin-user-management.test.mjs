import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

async function loadModule(relativePath, globals = {}, createClient) {
  const source = readFileSync(new URL(relativePath, import.meta.url), 'utf8');
  const context = vm.createContext({ Response, Request, console, ...globals });
  const module = new vm.SourceTextModule(stripTypeScriptTypes(source), { context });
  await module.link(() => new vm.SyntheticModule(['createClient'], function () {
    this.setExport('createClient', createClient);
  }, { context }));
  await module.evaluate();
  return module.namespace;
}

const { extractFunctionErrorMessage } = await loadModule('../src/lib/functionErrors.ts');

test('reads the backend JSON instead of the generic SDK message without consuming the response', async () => {
  const context = Response.json({ ok: false, message: 'No se pudo actualizar el perfil.' }, { status: 400 });
  assert.equal(await extractFunctionErrorMessage({
    message: 'Edge Function returned a non-2xx status code',
    context,
  }, null), 'No se pudo actualizar el perfil.');
  assert.equal((await context.json()).ok, false);
});

test('reports non-JSON responses and preserves transport errors', async () => {
  assert.match(await extractFunctionErrorMessage({
    context: new Response('<html>Bad gateway</html>', { status: 502 }),
  }, null), /HTTP 502/);
  assert.equal(await extractFunctionErrorMessage(new Error('Failed to fetch'), null), 'Failed to fetch');
  assert.equal(await extractFunctionErrorMessage(null, { message: 'Acción no soportada' }), 'Acción no soportada');
});

async function edgeHandler({ profileError = null } = {}) {
  let handler;
  const writes = [];
  const loggedErrors = [];
  const profile = {
    id: 'target-profile', auth_user_id: 'target-auth', email: 'target@example.test',
    full_name: 'Nombre Apellido', role: 'volunteer', active: true,
  };
  const adminClient = {
    auth: {
      getUser: async () => ({ data: { user: { id: 'admin-auth', user_metadata: { role: 'admin' } } } }),
      admin: {
        createUser: async () => ({ data: { user: { id: profile.auth_user_id, email: profile.email } } }),
        updateUserById: async () => ({ error: null }),
      },
    },
    from: () => {
      let payload;
      let lookupColumn;
      return {
        select() { return this; },
        eq(column) { lookupColumn = column; return this; },
        update(value) { payload = value; writes.push(value); return this; },
        upsert(value) { payload = value; writes.push(value); return this; },
        async maybeSingle() {
          return { data: lookupColumn === 'auth_user_id' ? { id: 'admin-profile', role: 'admin' } : profile };
        },
        async single() {
          if (profileError) return { data: null, error: { message: profileError } };
          if ('last_name' in payload) {
            return { data: null, error: { message: "Could not find the 'last_name' column of 'profiles' in the schema cache" } };
          }
          return { data: { ...profile, ...payload }, error: null };
        },
      };
    },
  };
  await loadModule('../supabase/functions/admin-user-management/index.ts', {
    console: { error: (...args) => loggedErrors.push(args) },
    Deno: {
      env: { get: (name) => ({ PROJECT_URL: 'https://example.test', SUPABASE_SERVICE_ROLE_KEY: 'test-only' })[name] },
      serve: (callback) => { handler = callback; },
    },
  }, () => adminClient);
  return {
    writes,
    loggedErrors,
    invoke: (action, changes = {}) => handler(new Request('https://example.test', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-only', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action, profileId: profile.id, fullName: 'Nombre Apellido', lastName: 'Apellido',
        email: profile.email, role: 'guest', active: false, password: 'test-only-password', ...changes,
      }),
    })),
  };
}

test('creates and updates profiles without a last_name database column', async () => {
  for (const action of ['create', 'update']) {
    for (const lastName of ['Apellido', '']) {
      const edge = await edgeHandler();
      const response = await edge.invoke(action, { lastName });
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.equal(data.ok, true);
      assert.equal(data.profile.full_name, 'Nombre Apellido');
      assert.equal(data.profile.role, 'guest');
      assert.equal(data.profile.active, false);
      assert.equal(edge.writes.length, 1);
      assert.equal('last_name' in edge.writes[0], false);
    }
  }
});

test('schema errors are logged and never converted to success by the word exist', async () => {
  const message = 'column profiles.example does not exist';
  const edge = await edgeHandler({ profileError: message });
  const response = await edge.invoke('update');
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { ok: false, message });
  assert.equal(edge.loggedErrors.length, 1);
  assert.equal(edge.loggedErrors[0][1].action, 'update');
});
