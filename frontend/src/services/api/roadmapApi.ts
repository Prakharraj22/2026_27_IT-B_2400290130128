import { apiRequest } from './client';
import type { CareerPlan } from './careerApi';

export function markStepComplete(id: string, target: string) {
  return apiRequest<CareerPlan>('/roadmap/' + encodeURIComponent(id) + '/complete?target=' +
    encodeURIComponent(target), { method: 'PATCH' });
}
