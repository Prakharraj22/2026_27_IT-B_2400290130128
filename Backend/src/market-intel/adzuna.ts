import { BadRequestException, Controller, Get, Injectable, Logger, Query } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../shared/database/prisma.service';

const day = 86400000;

const vocabulary = [
  'Python',
  'Java',
  'JavaScript',
  'TypeScript',
  'React',
  'Angular',
  'Vue',
  'Node.js',
  'SQL',
  'PostgreSQL',
  'MySQL',
  'MongoDB',
  'Redis',
  'Excel',
  'Power BI',
  'Tableau',
  'AWS',
  'Azure',
  'GCP',
  'Docker',
  'Kubernetes',
  'Terraform',
  'Git',
  'Linux',
  'Spring Boot',
  'C++',
  'C#',
  'Go',
  'Rust',
  'Scala',
  'Spark',
  'Kafka',
  'PyTorch',
  'TensorFlow',
  'Machine Learning',
  'Generative AI',
  'LLM',
  'MLOps',
  'DevOps',
  'REST API',
  'Selenium',
  'Snowflake',
  'Databricks',
];
const patterns = vocabulary.map((name) => ({
  name,
  pattern: new RegExp(
    '(?:^|[^a-z0-9])' + name.replace(/[.+]/g, '\\$&').replace('\\.', '\\.?') + '(?:s)?(?=$|[^a-z0-9])',
    'i',
  ),
}));

type Posting = {
  id: string;
  date: number;
  location: string;
  role: string;
  skills: string[];
  salary: number | null;
};
type Snapshot = { jobs: Posting[] };
interface Advert {
  id: string;
  created: string;
  title: string;
  description?: string;
  location?: { display_name?: string };
  salary_min?: number;
  salary_max?: number;
  salary_is_predicted?: string | number;
}

function normalize(ad: Advert): Posting[] {
  if (!ad?.id || typeof ad.title !== 'string' || !Number.isFinite(Date.parse(ad.created))) return [];
  const text = ad.title + ' ' + (ad.description ?? '');
  const low = Number(ad.salary_min);
  const high = Number(ad.salary_max);
  const disclosed = String(ad.salary_is_predicted) === '0' && low > 0 && high >= low && Number.isFinite(high);
  const role = ad.title
    .replace(/\b(junior|senior|sr|jr|lead)\b\.?/gi, '')
    .trim()
    .split(/\s+[|–-]\s+/)[0]
    .trim()
    .toLowerCase();
  return [
    {
      id: String(ad.id),
      date: Date.parse(ad.created),
      role: role || 'other',
      location: ad.location?.display_name?.split(',')[0].trim() || 'Unspecified',
      skills: patterns.filter((item) => item.pattern.test(text)).map((item) => item.name),
      salary: disclosed ? (low + high) / 2 : null,
    },
  ];
}

function percentile(sorted: number[], fraction: number) {
  const index = (sorted.length - 1) * fraction;
  const lower = Math.floor(index);
  return Math.round(sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower));
}

function counts(values: string[]) {
  const result = new Map<string, number>();
  for (const value of values) result.set(value, (result.get(value) ?? 0) + 1);
  return result;
}

export function summarize(jobs: Posting[], days: number, end: number, comparable: boolean) {
  const start = end - days * day;
  const current = jobs.filter((job) => job.date >= start && job.date < end);
  const previous = jobs.filter((job) => job.date >= start - days * day && job.date < start);
  const before = counts(previous.flatMap((job) => job.skills));
  const now = counts(current.flatMap((job) => job.skills));
  const trends = Array.from(new Set([...now.keys(), ...before.keys()]))
    .map((name) => {
      const count = now.get(name) ?? 0;
      const prior = before.get(name) ?? 0;
      return {
        name,
        count,
        change: comparable && prior ? Math.round((100 * (count - prior)) / prior) : null,
      };
    })
    .sort((a, b) => b.count - a.count);
  const locations = Array.from(counts(current.map((job) => job.location)), ([location, demand]) => ({
    location,
    demand,
  }))
    .sort((a, b) => b.demand - a.demand)
    .slice(0, 8);
  const groups = new Map<string, number[]>();
  for (const job of current) {
    if (job.salary === null) continue;
    const key = JSON.stringify([job.role, job.location]);
    const values = groups.get(key) ?? [];
    values.push(job.salary);
    groups.set(key, values);
  }
  const salaries = Array.from(groups)
    .filter(([, values]) => values.length >= 3)
    .map(([id, values]) => {
      const [role, location] = JSON.parse(id);
      values.sort((a, b) => a - b);
      return {
        id,
        role,
        location,
        sample: values.length,
        low: percentile(values, 0.25),
        median: percentile(values, 0.5),
        high: percentile(values, 0.75),
      };
    })
    .sort((a, b) => b.sample - a.sample)
    .slice(0, 20);
  return {
    total: current.length,
    comparable,
    trending: trends.slice(0, 15),
    locations,
    salaries,
    emerging: trends
      .filter((t) => t.count >= 3 && (t.change ?? 0) > 0)
      .sort((a, b) => Number(b.change) - Number(a.change))
      .slice(0, 8)
      .map((t) => t.name),
  };
}

@Injectable()
export class AdzunaMarket {
  constructor(private db: PrismaService) {}
  private readonly source = 'adzuna-in-it-v1';
  private busy = false;
  private failed = false;

  get configured() {
    return Boolean(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY);
  }

  async onApplicationBootstrap() {
    if (!this.configured || process.env.NODE_ENV === 'test') return;
    const today = new Date().toISOString().slice(0, 10);
    const existing = await this.db.jobPostingRaw.findUnique({
      where: { source_sourceId: { source: this.source, sourceId: today } },
    });
    if (!existing) void this.refresh();
  }

  @Cron('0 2 * * *', { timeZone: 'Asia/Kolkata' })
  async refresh() {
    if (!this.configured || this.busy) return;
    this.busy = true;
    try {
      const url = new URL('https://api.adzuna.com/v1/api/jobs/in/search/1');
      url.search = new URLSearchParams({
        app_id: process.env.ADZUNA_APP_ID!,
        app_key: process.env.ADZUNA_APP_KEY!,
        category: 'it-jobs',
        results_per_page: '50',
        sort_by: 'date',
        max_days_old: '1',
      }).toString();
      const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
      if (!response.ok) throw new Error('Provider error');
      const body = await response.json();
      if (!Array.isArray(body.results)) throw new Error('Invalid feed');
      const jobs: Posting[] = body.results.flatMap(normalize);
      if (body.results.length && !jobs.length) throw new Error('Invalid records');
      await this.store(jobs, new Date());
      this.failed = false;
    } catch {
      this.failed = true;
      Logger.warn(
        'Adzuna refresh failed. Check API access, quota and database availability.',
        'AdzunaMarket',
      );
    } finally {
      this.busy = false;
    }
  }

  async store(jobs: Posting[], date: Date) {
    const source = this.source;
    const sourceId = date.toISOString().slice(0, 10);
    const data = { rawPayload: { jobs }, processed: true, ingestedAt: date };
    await this.db.$transaction([
      this.db.jobPostingRaw.upsert({
        where: { source_sourceId: { source, sourceId } },
        create: { source, sourceId, ...data },
        update: data,
      }),
      this.db.jobPostingRaw.deleteMany({
        where: { source, ingestedAt: { lt: new Date(date.getTime() - 182 * day) } },
      }),
    ]);
  }

  async report(days: number) {
    const rows = await this.db.jobPostingRaw.findMany({
      where: { source: this.source, processed: true },
      orderBy: { ingestedAt: 'desc' },
      take: 182,
    });
    const latest = rows[0]?.ingestedAt;
    const end = latest?.getTime() ?? Date.now();
    const unique = new Map<string, Posting>();
    for (const row of rows) {
      for (const job of (row.rawPayload as unknown as Snapshot).jobs) {
        if (!unique.has(job.id)) unique.set(job.id, job);
      }
    }
    const covered = new Set(rows.map((row) => row.sourceId));
    const comparable = Array.from({ length: days * 2 }, (_, i) =>
      new Date(end - i * day).toISOString().slice(0, 10),
    ).every((date) => covered.has(date));
    return {
      configured: this.configured,
      failed: this.failed,
      updated: latest ?? null,
      ...summarize([...unique.values()], days, end, comparable),
    };
  }
}

@Controller({ path: 'market', version: '1' })
export class LiveMarketController {
  constructor(private market: AdzunaMarket) {}
  @Get('live')
  get(@Query('days') period = '30') {
    const days = Number(period);
    if (![7, 30, 90].includes(days)) throw new BadRequestException('Choose 7, 30 or 90 days');
    return this.market.report(days);
  }
}
