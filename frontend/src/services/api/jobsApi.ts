import { apiRequest } from './client';
import type { Job } from '../../types';

// Raw shape of Backend/src/matching/jobs.repository.ts / Prisma `Job` model.
interface BackendJob {
  id: string;
  title: string;
  company: string;
  description?: string;
  location?: string;
  remote: boolean;
  salaryMin?: number;
  salaryMax?: number;
  skillsRequired: string[];
  postedAt?: string;
}

interface MatchInfo {
  similarityScore: number;
  skillOverlapScore: number;
  finalScore: number | null;
  explanation?: string;
  matchingSkills: string[];
  missingSkills: string[];
}

interface MatchesResponse {
  data: Array<{ job: BackendJob } & MatchInfo>;
  meta: { page: number; limit: number; total: number; totalPages: number };
  hint?: string;
}

interface JobsResponse {
  data: BackendJob[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

interface SavedProfile { preferences: { savedJobIds?: string[] } }

async function getSavedIds(): Promise<Set<string>> {
  const profile = await apiRequest<SavedProfile>('/profiles/me');
  return new Set(profile.preferences?.savedJobIds ?? []);
}

function formatSalary(min?: number, max?: number): string {
  // `== null` (not falsy checks) so a legitimate salary of 0 isn't treated
  // the same as "not disclosed".
  if (min == null && max == null) return 'Not disclosed';
  const fmt = (n: number) => `$${Math.round(n / 1000)}k`;
  if (min != null && max != null) return `${fmt(min)} - ${fmt(max)}`;
  return fmt((min ?? max)!);
}

function daysAgo(iso?: string): number {
  if (!iso) return 0;
  const diff = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
}

// The backend's Job model (Backend/prisma/schema.prisma) only has
// { title, company, description, location, remote, salaryMin/Max,
// skillsRequired, postedAt }. It has no employment `type`, `experience`
// level, structured requirements/responsibilities/benefits, or company
// blurb, and no "saved job" endpoint exists — those are placeholders /
// client-only state below, not fabricated backend data.
function toJob(raw: BackendJob, match: MatchInfo | undefined, savedIds: Set<string>): Job {
  return {
    id: raw.id,
    title: raw.title,
    company: raw.company,
    location: raw.location || 'Not specified',
    remote: raw.remote,
    salary: formatSalary(raw.salaryMin, raw.salaryMax),
    experience: 'Not specified',
    type: 'Full-time',
    requiredSkills: raw.skillsRequired || [],
    matchingSkills: match?.matchingSkills || [],
    missingSkills: match?.missingSkills ?? raw.skillsRequired ?? [],
    compatibility: Math.round((match?.finalScore ?? 0) * 100),
    matchUnavailable: match?.finalScore == null,
    semanticScore: match?.similarityScore,
    skillContribution: match?.skillOverlapScore,
    matchExplanation: match?.explanation,
    description: raw.description || '',
    requirements: [],
    responsibilities: [],
    benefits: [],
    companyInfo: '',
    postedDaysAgo: daysAgo(raw.postedAt),
    saved: savedIds.has(raw.id),
  };
}

let lastHint: string | null = null;

export function getRecommendedJobsHint(): string | null {
  return lastHint;
}

// GET /v1/matches — personalized, ranked recommendations.
export async function getRecommendedJobs(): Promise<Job[]> {
  const res = await apiRequest<MatchesResponse>('/matches?limit=100');
  const savedIds = await getSavedIds();
  const jobs = res.data.map((m) => toJob(m.job, m, savedIds));
  lastHint = res.hint ?? null;
  return jobs;
}

// GET /v1/jobs/:id + GET /v1/matches/:jobId/why (deterministic score/skill breakdown).
export async function getJobDetails(id: string): Promise<Job | undefined> {
  const raw = await apiRequest<BackendJob>(`/jobs/${id}`).catch(() => undefined);
  if (!raw) return undefined;

  const match = await apiRequest<MatchInfo>(`/matches/${id}/why`).catch(() => undefined);
  const savedIds = await getSavedIds();
  return toJob(raw, match, savedIds);
}

export async function toggleSaveJob(id: string): Promise<boolean> {
  const profile = await apiRequest<SavedProfile>('/profiles/me', {
    method: 'PATCH', body: { toggleSavedJobId: id },
  });
  return profile.preferences.savedJobIds?.includes(id) ?? false;
}

// GET /v1/jobs — general browse/search, independent of the matching engine.
export async function searchJobs(params: { search?: string; location?: string; remote?: boolean } = {}): Promise<Job[]> {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.location) qs.set('location', params.location);
  if (params.remote !== undefined) qs.set('remote', String(params.remote));
  qs.set('limit', '50');

  const res = await apiRequest<JobsResponse>(`/jobs?${qs.toString()}`);
  const savedIds = await getSavedIds();
  return res.data.map((j) => toJob(j, undefined, savedIds));
}
