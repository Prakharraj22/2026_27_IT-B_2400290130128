import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../shared/database/prisma.service';
import { RedisService } from '../shared/redis/redis.service';
import { ConfigService } from '@nestjs/config';

export interface CachedMatch {
  jobId: string;
  score: number;
}

@Injectable()
export class MatchCacheRepository {
  private readonly logger = new Logger(MatchCacheRepository.name);
  private readonly cacheTtl: number;
  private readonly CACHE_KEY_PREFIX = 'match';

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly configService: ConfigService,
  ) {
    this.cacheTtl = this.configService.get<number>('cache.ttl') || 3600;
  }

  private getCacheKey(userId: string): string {
    return `${this.CACHE_KEY_PREFIX}:${userId}:minilm`;
  }

  async getCachedMatches(userId: string, version: string): Promise<CachedMatch[] | null> {
    try {
      if (this.redis.getClient()?.status !== 'ready') return null;
      const raw = await this.redis.get(this.getCacheKey(userId));
      if (!raw) return null;
      const cached = JSON.parse(raw);
      return cached.version === version ? cached.candidates : null;
    } catch {
      return null;
    }
  }

  async cacheMatches(userId: string, candidates: CachedMatch[], version: string, matches: CachedMatch[]): Promise<void> {
    try {
      if (this.redis.getClient()?.status === 'ready') {
        await this.redis.set(this.getCacheKey(userId), JSON.stringify({ version, candidates }), this.cacheTtl);
      }
    } catch (err) {
      this.logger.warn(`Redis cacheMatches failed: ${err.message}`);
    }

    if (matches.length > 0) {
      try {
        await this.prisma.$transaction(
          matches.map((m) =>
            this.prisma.matchCache.upsert({
              where: { userId_jobId: { userId, jobId: m.jobId } },
              update: { score: m.score, computedAt: new Date() },
              create: { userId, jobId: m.jobId, score: m.score },
            }),
          ),
        );
      } catch (err) {
        this.logger.warn(`Postgres match_cache persistence warning: ${err.message}`);
      }
    }
  }

  async invalidateCache(userId: string): Promise<void> {
    try {
      const key = this.getCacheKey(userId);
      if (this.redis.getClient()?.status === 'ready') await this.redis.del(key);
    } catch (err) {
      this.logger.warn(`Redis invalidateCache failed: ${err.message}`);
    }

    try {
      await this.prisma.matchCache.deleteMany({ where: { userId } });
    } catch (err) {
      this.logger.warn(`Postgres match_cache invalidation warning: ${err.message}`);
    }
  }

  async getDbMatches(userId: string): Promise<CachedMatch[]> {
    try {
      const rows = await this.prisma.matchCache.findMany({
        where: { userId },
        orderBy: { score: 'desc' },
      });
      return rows.map((r) => ({ jobId: r.jobId, score: r.score }));
    } catch {
      return [];
    }
  }
}
