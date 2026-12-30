import { apiRequest } from './client';
import type { Career, RoadmapStep, SkillGapItem } from '../../types';

export interface CareerPlan {
  careers: Career[];
  targetId: string;
  gaps: SkillGapItem[];
  steps: RoadmapStep[];
}

export function getPlan(target = '') {
  return apiRequest<CareerPlan>('/careers?target=' + encodeURIComponent(target));
}

export async function getCareerRecommendations() {
  return (await getPlan()).careers;
}

export async function getCareerDetails(id: string) {
  return (await getPlan(id)).careers.find(c => c.id === id);
}
