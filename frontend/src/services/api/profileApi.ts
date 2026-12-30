import { apiRequest } from './client';
import type { User, UserSkill, Project, Experience, Certification } from '../../types';

// Shape returned by GET/PATCH /v1/profiles/me (see Backend/src/profiles/dto/profile-response.dto.ts).
interface BackendProfile {
  id: string;
  userId: string;
  email?: string;
  fullName?: string;
  headline?: string;
  location?: string;
  yearsExperience?: number;
  skills: string[];
  projects: Project[];
  experience: Experience[];
  certifications: Certification[];
  preferences: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

const AVATAR_COLORS = ['#F87171', '#FB923C', '#FBBF24', '#4ADE80', '#22D3EE', '#818CF8', '#F472B6'];

function colorForName(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function experienceLevelFromYears(years?: number): User['experienceLevel'] {
  if (years === undefined || years === null) return 'Student';
  if (years === 0) return 'Fresher';
  if (years <= 3) return '1-3 years';
  if (years <= 5) return '3-5 years';
  return '5+ years';
}

// Inverse of experienceLevelFromYears, for writing the onboarding/profile
// form's categorical selection back to the backend's numeric yearsExperience.
// Picks the midpoint of each bucket; 'Student' has no numeric equivalent.
function yearsFromExperienceLevel(level?: User['experienceLevel']): number | undefined {
  switch (level) {
    case 'Fresher': return 0;
    case '1-3 years': return 2;
    case '3-5 years': return 4;
    case '5+ years': return 6;
    default: return undefined;
  }
}

// The backend's Profile schema only stores { fullName, headline, location,
// yearsExperience, skills, preferences }. Fields the UI wants but the backend
// doesn't model yet (education, graduationYear, targetCareer) are kept inside
// the generic `preferences` JSON bag, which the schema documents as being for
// exactly this kind of flexible, non-core data.
function toUser(p: BackendProfile): User {
  const prefs = p.preferences || {};
  const filledFields = [p.fullName, p.headline, p.location, p.yearsExperience != null, p.skills?.length > 0].filter(Boolean).length;
  return {
    id: p.userId,
    name: p.fullName || '',
    email: p.email || '',
    location: p.location || '',
    education: (prefs.education as string) || '',
    graduationYear: (prefs.graduationYear as number) ?? new Date().getFullYear(),
    experienceLevel: experienceLevelFromYears(p.yearsExperience),
    avatarColor: colorForName(p.fullName || p.email || p.userId),
    targetCareer: (prefs.targetCareer as string) || '',
    profileCompleteness: Math.round((filledFields / 5) * 100),
  };
}

// GET /v1/profiles/me
export async function getProfile(): Promise<User> {
  const profile = await apiRequest<BackendProfile>('/profiles/me');
  return toUser(profile);
}

// PATCH /v1/profiles/me — merges UI-only fields into `preferences` so a
// partial update never clobbers previously stored preference data.
export async function updateProfile(updates: Partial<User> & { manualSkills?: UserSkill[]; interests?: string[] }): Promise<User> {
  const nextPreferences: Record<string, unknown> = {};
  if (updates.manualSkills) nextPreferences.manualSkills = updates.manualSkills;
  if (updates.interests) nextPreferences.interests = updates.interests;
  if (updates.education !== undefined) nextPreferences.education = updates.education;
  if (updates.graduationYear !== undefined) nextPreferences.graduationYear = updates.graduationYear;
  if (updates.targetCareer !== undefined) nextPreferences.targetCareer = updates.targetCareer;

  const body: Record<string, unknown> = {};
  if (Object.keys(nextPreferences).length) body.preferences = nextPreferences;
  if (updates.name !== undefined) body.fullName = updates.name;
  if (updates.location !== undefined) body.location = updates.location;
  if (updates.experienceLevel !== undefined) {
    const years = yearsFromExperienceLevel(updates.experienceLevel);
    body.yearsExperience = years ?? null;
  }

  const updated = await apiRequest<BackendProfile>('/profiles/me', { method: 'PATCH', body });
  return toUser(updated);
}

export async function getSkills(): Promise<UserSkill[]> {
  const profile = await apiRequest<BackendProfile>('/profiles/me');
  const manual = profile.preferences?.manualSkills;
  const levels = new Map<string, UserSkill['proficiency']>();
  if (Array.isArray(manual)) {
    for (const skill of manual) {
      if (typeof skill?.name === 'string') levels.set(skill.name.trim().toLowerCase(), skill.proficiency);
    }
  }
  return profile.skills.map(name => ({
    name, proficiency: levels.get(name.toLowerCase()) ?? 'Intermediate',
    imported: !levels.has(name.toLowerCase()),
  }));
}

// Projects/Experience/Certifications live directly on Profile (JSONB arrays,
// same pattern as `skills`), fully user-owned — unlike `skills`, the backend
// doesn't reject writes to these through PATCH /profiles/me. Each add/remove
// does a read-modify-write against the current array so concurrent edits to
// other profile fields are never clobbered.
export async function getProjects(): Promise<Project[]> {
  const profile = await apiRequest<BackendProfile>('/profiles/me');
  return profile.projects || [];
}

export async function addProject(project: Omit<Project, 'id'>): Promise<Project[]> {
  const current = await apiRequest<BackendProfile>('/profiles/me');
  const projects = [...(current.projects || []), { ...project, id: crypto.randomUUID() }];
  const updated = await apiRequest<BackendProfile>('/profiles/me', { method: 'PATCH', body: { projects } });
  return updated.projects || [];
}

export async function removeProject(id: string): Promise<Project[]> {
  const current = await apiRequest<BackendProfile>('/profiles/me');
  const projects = (current.projects || []).filter((p) => p.id !== id);
  const updated = await apiRequest<BackendProfile>('/profiles/me', { method: 'PATCH', body: { projects } });
  return updated.projects || [];
}

export async function getExperience(): Promise<Experience[]> {
  const profile = await apiRequest<BackendProfile>('/profiles/me');
  return profile.experience || [];
}

export async function addExperience(entry: Omit<Experience, 'id'>): Promise<Experience[]> {
  const current = await apiRequest<BackendProfile>('/profiles/me');
  const experience = [...(current.experience || []), { ...entry, id: crypto.randomUUID() }];
  const updated = await apiRequest<BackendProfile>('/profiles/me', { method: 'PATCH', body: { experience } });
  return updated.experience || [];
}

export async function removeExperience(id: string): Promise<Experience[]> {
  const current = await apiRequest<BackendProfile>('/profiles/me');
  const experience = (current.experience || []).filter((e) => e.id !== id);
  const updated = await apiRequest<BackendProfile>('/profiles/me', { method: 'PATCH', body: { experience } });
  return updated.experience || [];
}

export async function getCertifications(): Promise<Certification[]> {
  const profile = await apiRequest<BackendProfile>('/profiles/me');
  return profile.certifications || [];
}

export async function addCertification(cert: Omit<Certification, 'id'>): Promise<Certification[]> {
  const current = await apiRequest<BackendProfile>('/profiles/me');
  const certifications = [...(current.certifications || []), { ...cert, id: crypto.randomUUID() }];
  const updated = await apiRequest<BackendProfile>('/profiles/me', { method: 'PATCH', body: { certifications } });
  return updated.certifications || [];
}

export async function removeCertification(id: string): Promise<Certification[]> {
  const current = await apiRequest<BackendProfile>('/profiles/me');
  const certifications = (current.certifications || []).filter((c) => c.id !== id);
  const updated = await apiRequest<BackendProfile>('/profiles/me', { method: 'PATCH', body: { certifications } });
  return updated.certifications || [];
}

export async function getInterests(): Promise<string[]> {
  const { preferences } = await apiRequest<BackendProfile>('/profiles/me');
  return Array.isArray(preferences?.interests) ? preferences.interests.filter(v => typeof v === 'string') : [];
}
