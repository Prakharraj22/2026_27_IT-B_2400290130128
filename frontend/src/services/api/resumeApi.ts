import { apiRequest } from './client';
import type { ResumeAnalysis } from '../../types';

export async function uploadResume(file: File): Promise<ResumeAnalysis> {
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose a PDF smaller than 5 MB.');
  const body = new FormData();
  body.append('file', file);
  return apiRequest<ResumeAnalysis>('/resume/upload', { method: 'POST', body });
}
