import { useApp } from '../../context/AppContext';
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { Button } from '../../components/ui';
import { useToast } from '../../components/ui/Toast';
import { StepPersonal } from './StepPersonal';
import { StepSkills } from './StepSkills';
import { StepInterests } from './StepInterests';
import { StepCareerGoal } from './StepCareerGoal';
import { StepResume } from './StepResume';
import { updateProfile } from '../../services/api/profileApi';
import type { UserSkill } from '../../types';

export interface OnboardingData {
  name: string;
  location: string;
  education: string;
  graduationYear: string;
  experienceLevel: string;
  skills: UserSkill[];
  interests: string[];
  careerGoal: string;
}

const stepLabels = ['Personal', 'Skills', 'Interests', 'Career Goal', 'Resume'];

export function Onboarding() {
  const [step, setStep] = useState(0);
  const [data, setData] = useState<OnboardingData>({
    name: '', location: '', education: '', graduationYear: '', experienceLevel: '',
    skills: [], interests: [], careerGoal: '',
  });
  const navigate = useNavigate();
  useEffect(() => { window.scrollTo({top: 0, behavior: 'instant'}); }, [step]);
  const { showToast } = useToast();

  const update = (updates: Partial<OnboardingData>) => setData((d) => ({ ...d, ...updates }));

  const next = () => setStep((s) => Math.min(s + 1, stepLabels.length - 1));
  const back = () => setStep((s) => Math.max(s - 1, 0));

  const experienceLevels = ['Student', 'Fresher', '1-3 years', '3-5 years', '5+ years'] as const;

  const { login } = useApp();
  const [saving, setSaving] = useState(false);
  const finishOnboarding = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const saved = await updateProfile({
        manualSkills: data.skills.length ? data.skills : undefined,
        interests: data.interests.length ? data.interests : undefined,
        name: data.name || undefined,
        location: data.location || undefined,
        education: data.education || undefined,
        graduationYear: data.graduationYear ? Number(data.graduationYear) : undefined,
        experienceLevel: experienceLevels.includes(data.experienceLevel as (typeof experienceLevels)[number])
          ? (data.experienceLevel as (typeof experienceLevels)[number])
          : undefined,
        targetCareer: data.careerGoal || undefined,
      });
      login(saved);
      navigate('/dashboard', { replace: true });
    } catch {
      showToast('Could not save your profile. Your entries are still here. Please retry.', 'error');
      setSaving(false);
    }
  };

  return (
    <main className="orbit-setup">
      <aside>
        <Link to="/" className="orbit-brand"><i className="orbit-mark"/>CareerAI</Link>
        <div>
          <p className="orbit-kicker">Profile setup</p>
          <h1>Build your path</h1>
          <ol aria-label="Setup progress">{stepLabels.map((label,i) =>
            <li key={label} aria-current={i === step ? 'step' : undefined} data-done={i < step}>
              <span>{i < step ? <Check size={17}/> : i+1}</span><b>{label}</b>
            </li>)}</ol>
        </div>
      </aside>
      <div className="orbit-wizard">
        <p className="orbit-kicker" aria-live="polite">Step 0{step + 1} / 05</p>
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.2 }}
          >
            {step === 0 && <StepPersonal data={data} update={update} />}
            {step === 1 && <StepSkills data={data} update={update} />}
            {step === 2 && <StepInterests data={data} update={update} />}
            {step === 3 && <StepCareerGoal data={data} update={update} />}
            {step === 4 && <fieldset disabled={saving}><StepResume onDone={finishOnboarding} /></fieldset>}
          </motion.div>
        </AnimatePresence>

        {step === 4 && !saving && <Button variant="ghost" onClick={back}><ArrowLeft size={16}/> Back</Button>}
        {step < 4 && (
          <div className="mt-8 flex items-center justify-between">
            <Button variant="ghost" onClick={back} disabled={step === 0} icon={<ArrowLeft className="h-4 w-4" />}>
              Back
            </Button>
            <Button onClick={next} icon={<ArrowRight className="h-4 w-4" />} className="flex-row-reverse">
              Continue
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}
