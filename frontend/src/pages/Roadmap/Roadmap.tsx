import { useState } from 'react';
import { Topbar } from '../../components/layout/Topbar';
import { Card, Select, ProgressBar, Skeleton } from '../../components/ui';
import { RoadmapStepItem } from '../../components/roadmap/RoadmapStepItem';
import { markStepComplete } from '../../services/api/roadmapApi';
import { useToast } from '../../components/ui/Toast';
import { useCareerPlan } from '../useCareerPlan';
import { careers } from '../../data/careers';

export function Roadmap() {
  const { plan, target, setTarget, update, failed } = useCareerPlan();
  const steps = plan?.steps;
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const handleComplete = async (id: string) => {
    if (saving) return;
    setSaving(true);
    try {
      update(await markStepComplete(id, target));
      showToast('Step marked complete!', 'success');
    } catch {
      showToast('Could not save this step. Refresh and try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const overallProgress = steps
    ? Math.round(steps.reduce((sum, s) => sum + s.progress, 0) / steps.length)
    : 0;

  return (
    <div>
      <Topbar title="Your Personalized Roadmap" subtitle="Your path from current skills to your target career." />
      <div className="mb-6 lg:hidden">
        <h1 className="text-xl font-bold">Your Personalized Roadmap</h1>
        <p className="mt-1 text-sm text-muted-light dark:text-muted-dark">Your path from current skills to your target career.</p>
      </div>

      <Card className="mb-6 p-4">
        <div className="max-w-xs">
          <Select label="Target career" value={target} onChange={(e) => setTarget(e.target.value)}>
            {!target && <option value="">Loading...</option>}
            {careers.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </Select>
        </div>
      </Card>

      <Card className="mb-8 p-5">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-semibold text-ink-light dark:text-ink-dark">Overall Progress</p>
          <p className="text-sm tabular text-muted-light dark:text-muted-dark">{overallProgress}%</p>
        </div>
        <ProgressBar value={overallProgress} />
      </Card>

      {failed ? <p role="alert">Unable to load this path. Choose another career or refresh.</p> : !steps ? (
        <div className="space-y-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-20 w-full" />)}
        </div>
      ) : (
        <div>
          {steps.map((step, i) => (
            <RoadmapStepItem key={step.id + step.status} step={step} isLast={i === steps.length - 1} onMarkComplete={handleComplete} />
          ))}
        </div>
      )}
    </div>
  );
}
