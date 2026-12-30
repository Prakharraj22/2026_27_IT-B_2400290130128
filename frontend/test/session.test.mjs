import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => server.close());
const load = name => server.ssrLoadModule('/src/services/api/' + name + '.ts');
const client = await load('client');
const auth = await load('authApi');
const profile = await load('profileApi');
const jobs = await load('jobsApi');
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: k => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, v),
  removeItem: k => storage.delete(k),
} });
beforeEach(() => client.setTokens('first', 'old'));

test('a delayed logout cannot erase a new login', async () => {
  const pending = Promise.withResolvers();
  globalThis.fetch = () => pending.promise;
  const logout = auth.logout();
  assert.equal(client.hasAuthTokens(), false);
  client.setTokens('second', 'new');
  pending.resolve(new Response());
  await logout;
  assert.equal(client.getRefreshToken(), 'new');
});

test('an old refresh cannot replace the new account', async () => {
  const pending = Promise.withResolvers();
  const started = Promise.withResolvers();
  globalThis.fetch = async url => {
    if (!url.endsWith('/refresh')) return new Response(null, { status: 401 });
    started.resolve();
    return pending.promise;
  };
  const request = client.apiRequest('/profiles/me');
  await started.promise;
  client.setTokens('second', 'new');
  pending.resolve(Response.json({ accessToken: 'stale', refreshToken: 'stale' }));
  await assert.rejects(request, /Session changed/);
  assert.equal(client.getAccessToken(), 'second');
});

test('temporary refresh failure preserves credentials, rejection clears them', async () => {
  for (const status of [503, 401]) {
    globalThis.fetch = async url => new Response(null, { status: url.endsWith('/refresh') ? status : 401 });
    await assert.rejects(client.apiRequest('/profiles/me'));
    assert.equal(client.hasAuthTokens(), status === 503);
  }
});

test('onboarding sends skills and interests, and zero years counts as complete', async () => {
  const manualSkills = [{ name: 'SQL', proficiency: 'Advanced' }];
  const interests = ['Data'];
  const saved = { userId: 'u', fullName: 'Sam', location: 'Delhi', headline: 'Dev',
    skills: ['SQL'], yearsExperience: 0, preferences: { manualSkills, interests } };
  globalThis.fetch = async (_, options) => {
    if (options.method === 'PATCH') assert.deepEqual(JSON.parse(options.body), {
      preferences: { manualSkills, interests }, yearsExperience: 0,
    });
    return Response.json(saved);
  };
  const user = await profile.updateProfile({ manualSkills, interests, experienceLevel: 'Fresher' });
  assert.equal(user.profileCompleteness, 100);
  assert.equal((await profile.getSkills())[0].proficiency, 'Advanced');
  assert.deepEqual(await profile.getInterests(), interests);
});

test('bookmark state comes from the authenticated profile', async () => {
  globalThis.fetch = async (_, options) => {
    assert.deepEqual(JSON.parse(options.body), { toggleSavedJobId: 'job' });
    return Response.json({ preferences: { savedJobIds: options.headers.Authorization === 'Bearer first' ? ['job'] : [] } });
  };
  assert.equal(await jobs.toggleSaveJob('job'), true);
  client.setTokens('second', 'new');
  assert.equal(await jobs.toggleSaveJob('job'), false);
});
