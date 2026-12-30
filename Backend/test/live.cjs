// Run after npm run build. Only disposable local accounts are removed.
require('dotenv').config({ quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Test } = require('@nestjs/testing');
const { ConfigModule } = require('@nestjs/config');
const { APP_GUARD } = require('@nestjs/core');
const { ValidationPipe, VersioningType } = require('@nestjs/common');
const request = require('supertest');
const { SharedModule } = require('../dist/src/shared/shared.module');
const { RedisService } = require('../dist/src/shared/redis/redis.service');
const { PrismaService } = require('../dist/src/shared/database/prisma.service');
const { ProfilesModule } = require('../dist/src/profiles/profiles.module');
const { ProfilesRepository } = require('../dist/src/profiles/profiles.repository');
const { JwtAuthGuard } = require('../dist/src/auth/guards/jwt-auth.guard');

function samplePdf() {
  const stream = 'BT /F1 12 Tf 50 750 Td (JavaScript Python C++ Node.js) Tj 0 -24 Td (Projects) Tj 0 -24 Td (Test Project) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
  ];
  let pdf = '%PDF-1.4\n';
  let refs = 'xref\n0 6\n0000000000 65535 f \n';
  objects.forEach((obj, i) => {
    refs += String(pdf.length).padStart(10, '0') + ' 00000 n \n';
    pdf += (i + 1) + ' 0 obj\n' + obj + '\nendobj\n';
  });
  return Buffer.from(pdf + refs + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + pdf.length + '\n%%EOF');
}

async function run() {
  assert(['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL).hostname));
  const useRedis = process.argv.includes('--redis');
  const builder = Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({ isGlobal: true, load: [require('../dist/src/shared/config/configuration').default] }),
      SharedModule, ProfilesModule, require('../dist/src/matching/matching.module').MatchingModule,
    ],
    controllers: [require('../dist/src/market-intel/adzuna').LiveMarketController],
    providers: [require('../dist/src/market-intel/adzuna').AdzunaMarket, { provide: APP_GUARD, useClass: JwtAuthGuard }],
  });
  if (!useRedis) builder.overrideProvider(RedisService).useValue({ getClient: () => null });
  const mod = await builder.compile();
  const app = mod.createNestApplication();
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true,
    transform: true, transformOptions: { enableImplicitConversion: true } }));
  const db = app.get(PrismaService);
  const redis = useRedis ? app.get(RedisService) : null;
  const cacheKey = id => 'match:' + id + ':minilm';
  const http = request(app.getHttpServer());
  const accounts = [];
  const source = 'live-' + randomUUID();
  const userIds = [];
  async function signup() {
    const credentials = { email: 'live-' + randomUUID() + '@example.org', password: randomUUID() };
    accounts.push(credentials.email);
    const { body: { user } } = await http.post('/v1/auth/register').send(credentials).expect(201);
    userIds.push(user.id);
    const { body } = await http.post('/v1/auth/login').send(credentials).expect(200);
    return { ...body, ...user };
  }
  try {
    const market = app.get(require('../dist/src/market-intel/adzuna').AdzunaMarket);
    market.source = source;
    market.onApplicationBootstrap = () => {};
    await app.init();
    if (redis) assert.equal(await redis.isHealthy(), true);
    const a = await signup(), b = await signup();
    const me = (u, data) => (data ? http.patch('/v1/profiles/me').send(data) : http.get('/v1/profiles/me'))
      .set('Authorization', 'Bearer ' + u.accessToken).expect(200).then(r => r.body);
    await http.get('/v1/profiles/me').expect(401);
    const manualSkills = [{ name: 'SQL', proficiency: 'Advanced' }];
    const preferences = { manualSkills, interests: ['Data'], targetCareer: 'Analyst' };
    const saved = await me(a, { fullName: 'Live Test', yearsExperience: 0, preferences });
    assert.equal(saved.email, a.email);
    assert.equal(saved.yearsExperience, 0);
    assert.deepEqual(saved.skills, ['SQL']);
    await Promise.all([me(a, { toggleSavedJobId: 'one' }), me(a, { preferences: { education: 'BSc' } })]);
    assert.deepEqual((await me(a)).preferences, { ...preferences, education: 'BSc', savedJobIds: ['one'] });
    assert.deepEqual((await me(b)).preferences, {});
    await me(a, { toggleSavedJobId: 'one', preferences: { manualSkills: [] } });
    assert.deepEqual((await me(a)).skills, []);
    assert.deepEqual((await me(a)).preferences.savedJobIds, []);
    console.log('PASS live onboarding, profile, concurrent updates, bookmark isolation and removal');
    await me(a, { preferences: { manualSkills } });
    const upload = data => http.post('/v1/resume/upload').set('Authorization', 'Bearer ' + a.accessToken)
      .attach('file', data, 'test.pdf');
    await upload(Buffer.from('invalid')).expect(400);
    const result = (await upload(samplePdf()).expect(201)).body;
    assert.deepEqual(result.skillsDetected.sort(), ['C++', 'JavaScript', 'Node.js', 'Python']);
    assert.deepEqual(result.projectsDetected, ['Test Project']);
    assert.deepEqual((await me(a)).skills.sort(), [...result.skillsDetected, 'SQL']);
    assert.deepEqual((await me(b)).skills, []);
    console.log('PASS PDF parsing, skill persistence and account isolation');
    const repo = app.get(ProfilesRepository);
    const vector = Array(1536).fill(0);
    vector[0] = 1;
    await repo.updateEmbedding(a.id, vector);
    assert.deepEqual(await repo.getProfileEmbedding(a.id), vector);
    const [row] = await db.$queryRaw`SELECT embedding OPERATOR(public.<=>) embedding AS distance FROM auth.profiles WHERE user_id = ${a.id}::uuid`;
    assert.equal(row.distance, 0);
    console.log('PASS pgvector write, read and distance');
    const list = (u, params = {}) => http.get('/v1/matches').query(params)
      .set('Authorization', 'Bearer ' + u.accessToken).expect(200).then(r => r.body);
    assert.ok((await list(b)).hint);
    const web = ['React', 'TypeScript', 'CSS'];
    const data = ['Python', 'SQL', 'Statistics'];
    const createJob = (title, skillsRequired, remote) => db.job.create({ data: {
      title, skillsRequired, remote, location: source, company: 'Live Test', source, sourceId: randomUUID(),
    } });
    const frontend = await createJob('Frontend UI Developer', web, true);
    const analyst = await createJob('Data Analyst', data, false);
    const setGoal = (u, targetCareer, skills) => me(u, { preferences: {
      targetCareer, interests: [], manualSkills: skills.map(name => ({ name, proficiency: 'Advanced' })),
    } });
    await setGoal(a, 'Frontend UI Developer', web);
    const filters = { location: source };
    await setGoal(b, 'Building interactive user interfaces for websites', []);
    const semantic = await list(b, filters);
    assert.ok(semantic.data.every(r => r.skillOverlapScore === 0));
    assert.equal(semantic.data[0].job.id, frontend.id);
    assert.ok(semantic.data[0].similarityScore > semantic.data[1].similarityScore);
    console.log('PASS semantic-only ranking', semantic.data.map(r => r.similarityScore));
    await setGoal(b, 'Data Analyst', data);
    const left = await list(a, filters);
    const right = await list(b, filters);
    assert.equal(left.data[0].job.id, frontend.id);
    assert.equal(right.data[0].job.id, analyst.id);
    for (const result of [left, right]) {
      assert.equal(result.meta.total, 2);
      assert.ok(result.data[0].similarityScore > result.data[1].similarityScore);
      assert.ok(result.data[0].finalScore > result.data[1].finalScore);
      console.log('PASS', result.data.map(r => [r.job.title, r.similarityScore, r.finalScore]));
    }
    const detail = await http.get('/v1/matches/' + frontend.id + '/why')
      .set('Authorization', 'Bearer ' + a.accessToken).expect(200);
    assert.equal(detail.body.finalScore, left.data[0].finalScore);
    assert.deepEqual(detail.body.matchingSkills, web);
    assert.equal((await list(a, { ...filters, remote: 'false' })).meta.total, 1);
    assert.equal((await list(a, { ...filters, remote: 'false' })).data[0].job.id, analyst.id);
    const original = await list(b, { limit: 100 });
    assert.ok(original.data.length >= 2);
    if (redis) {
      const key = cacheKey(b.id);
      const entry = JSON.parse(await redis.get(key));
      assert.ok(entry.candidates.length >= 2);
      assert.ok(await redis.getClient().ttl(key) > 0);
      const repeated = await list(b, { limit: 100 });
      assert.deepEqual(repeated.data, original.data);
      console.log('PASS Redis connection, cached ranking and expiry');
    }
    assert.ok(await db.matchCache.count({ where: { userId: b.id } }) >= 2);
    assert.ok(original.data.every(r => r.finalScore >= 0 && r.finalScore <= 1));
    await setGoal(b, 'Frontend UI Developer', web);
    const changed = await list(b, { limit: 100 });
    assert.ok(changed.data.findIndex(r => r.job.id === frontend.id) < changed.data.findIndex(r => r.job.id === analyst.id));
    assert.equal((await list(b, filters)).data[0].job.id, frontend.id);
    await db.job.update({ where: { id: frontend.id }, data: { title: 'Changed job title' } });
    const oldKey = (await db.job.findUnique({ where: { id: frontend.id } })).embeddingKey;
    await list(b, filters);
    assert.notEqual((await db.job.findUnique({ where: { id: frontend.id } })).embeddingKey, oldKey);
    console.log('PASS match explanation, filters, profile reranking and edited job reindexing');
    const careerPlan = (user, target = '') => http.get('/v1/careers').query({target})
      .set('Authorization', 'Bearer ' + user.accessToken).expect(200).then(r => r.body);
    const complete = id => http.patch('/v1/roadmap/' + id + '/complete?target=data-analyst')
      .set('Authorization', 'Bearer ' + b.accessToken);
    await http.get('/v1/careers').expect(401);
    const initialPlan = await careerPlan(b, 'data-analyst');
    await setGoal(b, 'Data Analyst', data);
    const analystPlan = await careerPlan(b);
    assert.equal(analystPlan.targetId, 'data-analyst');
    assert.equal(analystPlan.careers[0].id, analystPlan.targetId);
    assert.deepEqual(analystPlan.gaps.map(g => g.name), ['Excel','Power BI']);
    assert(initialPlan.gaps.length > analystPlan.gaps.length);
    await complete(analystPlan.steps[1].id).expect(409);
    await complete(analystPlan.steps[0].id).expect(200);
    await complete(analystPlan.steps[0].id).expect(200);
    const restored = await careerPlan(b);
    assert.equal(restored.steps[0].status, 'Completed');
    assert.equal(restored.steps[1].status, 'In Progress');
    assert.equal((await careerPlan(a, 'data-analyst')).steps.find(s => s.skill === 'Excel').status === 'Completed', false);
    console.log('Career ranking, dynamic gaps, prerequisites, persistence and isolation passed');
    await http.get('/v1/market/live').expect(401);
    const marketReport = days => http.get('/v1/market/live?days=' + days)
      .set('Authorization', 'Bearer ' + a.accessToken);
    await marketReport(8).expect(400);
    const originalFetch = global.fetch;
    const originalEnv = process.env;
    try {
      process.env = {...originalEnv, ADZUNA_APP_ID:'fixture', ADZUNA_APP_KEY:'fixture'};
      const now = Date.now();
      for(let i=1;i<14;i++){
        const date = new Date(now-i*86400000);
        await market.store(i===9 ? [{id:'prior',date:date.getTime(),location:'Pune',role:'developer',skills:['Python'],salary:null}] : [],date);
      }
      global.fetch = async () => Response.json({results:[1,2,3,4,4].map(id=>({
        id:String(id), title:'Developer',description:'Python Python JavaScript', location:{display_name:'Pune, India'},
        created:new Date(now-60000).toISOString(),salary_min:id*100000,salary_max:id*100000,
        salary_is_predicted:id===4?'1':'0'
      }))});
      await market.refresh();
      await market.refresh();
      const {body} = await marketReport(7).expect(200);
      assert.equal(body.total,4);
      assert.equal(body.salaries[0].median,200000);
      assert.equal(body.salaries[0].sample,3);
      assert.equal(body.locations[0].demand,4);
      assert.equal(body.trending.find(t=>t.name==='Python').change,300);
      assert(!body.trending.some(t=>t.name==='Java'));
      assert.equal((await marketReport(30).expect(200)).body.comparable,false);
      global.fetch = async () => new Response(null,{status:429});
      await market.refresh();
      assert.equal((await marketReport(7).expect(200)).body.total,4);
      console.log('PASS market import fixtures, deduplication, growth, salaries, outage recovery on PostgreSQL');
    } finally {
      global.fetch = originalFetch;
      process.env = originalEnv;
      await db.jobPostingRaw.deleteMany({where:{source}});
    }
    const refresh = token => http.post('/v1/auth/refresh').send({ refreshToken: token });
    const rotated = (await refresh(a.refreshToken).expect(200)).body;
    await me(rotated);
    await http.post('/v1/auth/logout').set('Authorization', 'Bearer ' + rotated.accessToken)
      .send({ refreshToken: rotated.refreshToken }).expect(200);
    await refresh(rotated.refreshToken).expect(401);
    console.log('PASS authentication, refresh and logout');
  } finally {
    try {
      const where = { email: { in: accounts } };
      if (redis) await Promise.all(userIds.map(id => redis.del(cacheKey(id))));
      await db.matchCache.deleteMany({ where: { userId: { in: userIds } } });
      await db.job.deleteMany({ where: { source } });
      await db.user.deleteMany({ where });
      assert.equal(await db.user.count({ where }), 0);
      console.log('Disposable accounts removed');
    } finally { await app.close(); }
  }
}
run().catch(err => { console.error(err.message); process.exitCode = 1; });
