import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Card, Button } from '../../components/ui';
import { ResumeUploader } from '../../components/resume/ResumeUploader';
import { uploadResume } from '../../services/api/resumeApi';

type Phase = 'idle' | 'uploading' | 'processing' | 'analyzing' | 'complete';

const phaseLabels: Record<Phase, string> = {
  idle: '',
  uploading: 'Uploading...',
  processing: 'Processing...',
  analyzing: 'Analyzing...',
  complete: 'Completed',
};

export function StepResume({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<Phase>('idle');

  const [message, setMessage] = useState('');
  const handleFile = async (file: File) => {
    setMessage('');
    setPhase('uploading');
    try {
      const result = await uploadResume(file);
      setMessage(result.skillsDetected.length ? 'Imported ' + result.skillsDetected.join(', ') : 'No catalog skills found. Previous skills were preserved.');
      setPhase('complete');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Upload failed. Please retry.');
      setPhase('idle');
    }
  };

  return (
    <Card className="p-6">
      <h2 className="text-lg font-bold">Resume Upload</h2>
      <p className="mt-1 text-sm text-muted-light dark:text-muted-dark">Import recognized technical skills from your resume.</p>

      <div className="mt-6">
        {phase === 'complete' ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-success-500/40 bg-success-50 dark:bg-success-500/10 px-6 py-12 text-center">
            <CheckCircle2 className="mb-3 h-10 w-10 text-success-600 dark:text-success-500" />
            <p className="text-base font-semibold">{message}</p>
            <Button className="mt-5" onClick={onDone}>
              Go to Dashboard
            </Button>
          </div>
        ) : phase === 'idle' ? (
          <ResumeUploader onFileSelected={handleFile} />
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-border-light dark:border-border-dark px-6 py-16 text-center">
            <div className="mb-4 h-8 w-8 animate-spin rounded-full border-2 border-primary-200 border-t-primary-600" />
            <p className="text-sm font-medium text-ink-light dark:text-ink-dark">{phaseLabels[phase]}</p>
          </div>
        )}
      </div>

      {phase === 'idle' && message && <p role="alert">{message}</p>}
      {phase === 'idle' && (
        <button onClick={onDone} className="mt-5 text-xs text-muted-light dark:text-muted-dark hover:text-ink-light dark:hover:text-ink-dark">
          Skip for now
        </button>
      )}
    </Card>
  );
}
