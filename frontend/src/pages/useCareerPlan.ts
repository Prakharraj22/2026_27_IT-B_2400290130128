import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getPlan, type CareerPlan } from '../services/api/careerApi';

export function useCareerPlan() {
  const [params, navigate] = useSearchParams();
  const requested = params.get('target') || '';
  const [plan, setPlan] = useState<CareerPlan>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setPlan(undefined);
    setFailed(false);
    getPlan(requested).then(result => {
      if (active) setPlan(result);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [requested]);

  return { plan, failed, target: plan?.targetId ?? requested,
    setTarget: (target: string) => navigate({ target }),
    update: (result: CareerPlan) => setPlan(current => current?.targetId === result.targetId ? result : current) };
}
