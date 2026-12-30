import { AccountLayout } from '../../components/layout/AccountLayout';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Button, Input } from '../../components/ui';
import { forgotPassword } from '../../services/api/authApi';

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      setError('Enter a valid email address.');
      return;
    }
    setError('');
    setLoading(true);
    await forgotPassword(email);
    setLoading(false);
    setSent(true);
  };

  return (
    <AccountLayout caption="Account recovery">
          {sent ? (
            <div className="text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-success-50 text-success-600 dark:bg-success-500/10">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <h1 className="text-lg font-bold">Reset preview</h1>
              <p className="mt-1.5 text-sm text-muted-light dark:text-muted-dark">
                This demo does not send reset emails.
              </p>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-bold">Reset your password</h1>
              <p className="mt-1 text-sm text-muted-light dark:text-muted-dark">Preview the password reset flow. Email delivery is not connected.</p>
              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <Input label="Email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} error={error} />
                <Button type="submit" fullWidth loading={loading} icon={<Mail className="h-4 w-4" />}>
                  Send Reset Link
                </Button>
              </form>
            </>
          )}
          <Link to="/login" className="mt-5 flex items-center justify-center gap-1.5 text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-300">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to login
          </Link>
    </AccountLayout>
  );
}
