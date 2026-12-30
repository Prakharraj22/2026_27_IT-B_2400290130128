import { apiRequest } from './client';

export interface MarketReport {
  configured: boolean;
  failed: boolean;
  updated: string | null;
  comparable: boolean;
  total: number;
  trending: { name: string; count: number; change: number | null }[];
  emerging: string[];
  locations: { location: string; demand: number }[];
  salaries: {
    id: string;
    role: string;
    location: string;
    sample: number;
    low: number;
    median: number;
    high: number;
  }[];
}

export function getMarket(days: number) {
  return apiRequest<MarketReport>('/market/live?days=' + days);
}
