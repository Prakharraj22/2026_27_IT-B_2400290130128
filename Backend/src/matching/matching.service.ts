import { EMBEDDING_PROVIDER } from '../shared/interfaces/embedding-provider.interface';
import { LocalEmbeddings } from '../shared/local-embeddings';
import type { Job } from '@prisma/client';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { JobsRepository, JobFilters } from './jobs.repository';
import { MatchCacheRepository } from './match-cache.repository';
import { ProfilesService } from '../profiles/profiles.service';
import { EVENTS, UserProfileUpdatedEvent } from '../shared/events/event-bus.interface';
import { paginate } from '../shared/utils/pagination';

export interface MatchResult {
  job: Omit<Job, 'embeddingKey'>;
  similarityScore: number;
  skillOverlapScore: number;
  finalScore: number;
  matchingSkills: string[];
  missingSkills: string[];
}

@Injectable()
export class MatchingService {

  constructor(
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: LocalEmbeddings,
    private readonly jobsRepository: JobsRepository,
    private readonly matchCacheRepository: MatchCacheRepository,
    private readonly profilesService: ProfilesService,
  ) {}

  private breakdown(job: Job, skills: string[], similarity: number): MatchResult {
    const known = new Set(skills.map(s => s.trim().toLowerCase()));
    const required = new Map<string, string>();
    if (Array.isArray(job.skillsRequired)) {
      for (const item of job.skillsRequired) {
        if (typeof item === 'string' && item.trim()) required.set(item.trim().toLowerCase(), item.trim());
      }
    }
    const matchingSkills: string[] = [];
    const missingSkills: string[] = [];
    for (const [name, label] of required) {
      (known.has(name) ? matchingSkills : missingSkills).push(label);
    }
    const overlap = required.size ? matchingSkills.length / required.size : 0;
    const round = (n: number) => Math.round(n * 1000) / 1000;
    const { embeddingKey, ...publicJob } = job;
    return {
      job: publicJob, matchingSkills, missingSkills,
      similarityScore: round(similarity),
      skillOverlapScore: round(0.2 * overlap),
      finalScore: round(Math.min(1, similarity * 0.8 + overlap * 0.2)),
    };
  }

  async getMatches(userId: string, filters: JobFilters, page: number, limit: number) {
    const profile = await this.profilesService.getMyProfile(userId);
    const prepared = await this.embeddings.prepare(profile);
    if (!prepared) {
      return { ...paginate<MatchResult>([], 0, page, limit),
        hint: 'Add skills or a target career to your profile to see personalized jobs.' };
    }

    const filtered = Object.values(filters).some(v => v !== undefined);
    const cached = filtered ? null : await this.matchCacheRepository.getCachedMatches(userId, prepared.version);
    // Cache semantic scores only. Recompute the exact skill contribution from current data.
    const candidates = cached ?? (await this.jobsRepository.findSimilarJobs(prepared.vector, filters, 100))
      .map(({ id, score }) => ({ jobId: id, score }));
    const jobs = await this.jobsRepository.findByIds(candidates.map(c => c.jobId));
    const ranked = candidates.flatMap(candidate => {
      const job = jobs.get(candidate.jobId);
      return job ? [this.breakdown(job, profile.skills, candidate.score)] : [];
    }).sort((a, b) => b.finalScore - a.finalScore || a.job.id.localeCompare(b.job.id));
    if (!filtered && !cached) {
      await this.matchCacheRepository.cacheMatches(userId, candidates, prepared.version,
        ranked.map(r => ({ jobId: r.job.id, score: r.finalScore })));
    }
    return paginate(ranked.slice((page - 1) * limit, page * limit), ranked.length, page, limit);
  }

  async getMatchExplanation(userId: string, jobId: string) {
    const job = await this.jobsRepository.findById(jobId);
    if (!job) throw new NotFoundException({ code: 'JOB_NOT_FOUND', message: 'Job not found' });
    const profile = await this.profilesService.getMyProfile(userId);
    const prepared = await this.embeddings.prepare(profile);
    const [match] = prepared ? await this.jobsRepository.findSimilarJobs(prepared.vector, { id: jobId }, 1) : [];
    const { job: _, ...details } = this.breakdown(job, profile.skills, match?.score ?? 0);
    const matchedSkillCount = details.matchingSkills.length;
    const totalJobSkills = matchedSkillCount + details.missingSkills.length;
    const strength = details.finalScore >= 0.8 ? 'Strong' : details.finalScore >= 0.6 ? 'Good' : 'Partial';
    return {
      ...details, jobId, matchedSkillCount, totalJobSkills,
      scoreSource: match ? 'ranked' : 'unavailable',
      finalScore: match ? details.finalScore : null,
      explanation: match
        ? `${strength} match. You possess ${matchedSkillCount} of ${totalJobSkills} key skills required for this position.`
        : 'Add skills or a target career to see your match.',
    };
  }

  @OnEvent(EVENTS.USER_PROFILE_UPDATED)
  async handleProfileUpdated(event: UserProfileUpdatedEvent): Promise<void> {
    if (event.updatedFields.every(field => field === 'toggleSavedJobId')) return;
    await this.matchCacheRepository.invalidateCache(event.userId);
  }
}
