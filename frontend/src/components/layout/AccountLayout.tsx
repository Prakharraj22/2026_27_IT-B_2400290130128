import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export function AccountLayout({ children, caption }: { children: ReactNode; caption: string }) {
  const [closed, setClosed] = useState(false);
  return (
    <main className="orbit-account">
      <section className="orbit-visual">
        <div className="orbit-photo">
          <img className="orbit-helmet" src="/flight/dome.jpg" alt="" data-closed={closed} />
          <button
            type="button"
            aria-label={closed ? 'Open helmet' : 'Close helmet'}
            aria-pressed={closed}
            onClick={() => setClosed(!closed)}
          />
        </div>
        <Link to="/" className="orbit-brand">
          <i className="orbit-mark" />
          CareerAI
        </Link>
        <div className="orbit-slogan">
          <p className="orbit-kicker">Your career</p>
          <p>Launchpad</p>
        </div>
      </section>
      <section className="orbit-form">
        <div>
          <Link to="/" className="orbit-home">
            <ArrowLeft size={17} />
            Back to home
          </Link>
          <p className="orbit-kicker">{caption}</p>
          {children}
        </div>
      </section>
    </main>
  );
}
