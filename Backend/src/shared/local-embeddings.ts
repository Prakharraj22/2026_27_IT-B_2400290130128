import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { PrismaService } from './database/prisma.service';
import type { ProfilesService } from '../profiles/profiles.service';

const model = 'Xenova/all-MiniLM-L6-v2';
const key = (text: string) => createHash('sha256').update(model + ':q8:v1:' + text).digest('hex');
const strings = (v: unknown): string[] => Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
type Profile = Awaited<ReturnType<ProfilesService['getMyProfile']>>;

function profileText(p: Profile) {
  const prefs = p.preferences;
  const projects = p.projects.flatMap(item => [item?.title, ...strings(item?.skills)]);
  return [prefs.targetCareer, p.headline, ...p.skills, ...strings(prefs.interests),
    ...p.experience.map(item => item?.role), ...projects, prefs.education]
    .filter(v => typeof v === 'string' && v.trim()).join(', ').slice(0, 1200);
}

async function loadModel() {
  const { pipeline } = await import('@huggingface/transformers');
  return pipeline('feature-extraction', model, {
    dtype: 'q8', cache_dir: resolve(process.cwd(), '.models'),
    session_options: { intraOpNumThreads: 2 },
  });
}

@Injectable()
export class LocalEmbeddings {
  private loading?: ReturnType<typeof loadModel>;
  private indexing?: Promise<string>;
  private readonly logger = new Logger(LocalEmbeddings.name);

  constructor(private readonly db: PrismaService) {}

  async getEmbedding(text: string): Promise<number[]> {
    try {
      const encoder = await (this.loading ??= loadModel());
      const result = await encoder(text, { pooling: 'mean', normalize: true });
      const vector = Array.from(result.data, Number);
      if (vector.length !== 384 || !vector.every(Number.isFinite) || !vector.some(Boolean)) {
        throw new Error('Unexpected MiniLM output');
      }
      // Zero extension keeps cosine distance identical in the existing vector(1536) columns.
      return vector.concat(Array(1536 - vector.length).fill(0));
    } catch (error) {
      this.loading = undefined;
      this.logger.error('MiniLM inference failed: ' + error.message);
      throw new ServiceUnavailableException('The matching model is unavailable. Please retry.');
    }
  }

  async prepare(profile: Profile) {
    const text = profileText(profile);
    if (!text) return null;
    const fingerprint = key(text);
    const [stored] = await this.db.$queryRaw<{ vector: string }[]>`
      SELECT embedding::text AS vector FROM auth.profiles
      WHERE user_id = ${profile.userId}::uuid AND embedding_key = ${fingerprint}`;
    const vector: number[] = stored?.vector ? JSON.parse(stored.vector) : await this.getEmbedding(text);
    if (!stored?.vector) {
      await this.db.$executeRaw`UPDATE auth.profiles SET embedding = ${JSON.stringify(vector)}::public.vector,
        embedding_key = ${fingerprint} WHERE user_id = ${profile.userId}::uuid`;
    }
    const catalog = await this.indexJobs();
    return { vector, version: key(fingerprint + catalog + JSON.stringify(profile.skills)) };
  }

  indexJobs() {
    return this.indexing ??= this.syncJobs().finally(() => { this.indexing = undefined; });
  }

  private async syncJobs() {
    const jobs = await this.db.job.findMany({
      select: { id: true, title: true, skillsRequired: true, description: true, embeddingKey: true },
      orderBy: { id: 'asc' },
    });
    const keys: string[] = [];
    for (const job of jobs) {
      const text = [job.title, ...strings(job.skillsRequired), job.description].filter(Boolean).join(', ').slice(0, 1200);
      const fingerprint = key(text);
      keys.push(job.id, fingerprint);
      if (job.embeddingKey === fingerprint) continue;
      const vector = await this.getEmbedding(text);
      await this.db.$executeRaw`UPDATE matching.jobs SET embedding = ${JSON.stringify(vector)}::public.vector,
        embedding_key = ${fingerprint} WHERE id = ${job.id}::uuid`;
    }
    return key(keys.join(':'));
  }
}
