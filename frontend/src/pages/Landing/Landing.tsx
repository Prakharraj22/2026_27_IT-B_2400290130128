import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowDown,
  ArrowUp,
  Compass,
  FileText,
  Target,
  Map,
  Briefcase,
  TrendingUp,
  UserPlus,
  Upload,
  Sparkles,
  Route,
  Plus,
  X,
} from 'lucide-react';
import { useFlight } from './useFlight';
import './fonts.css';
import './flight.css';

const steps = [
  {
    n: '01',
    title: 'Create Profile',
    desc: 'Tell us your education, skills and where you want to go.',
    icon: UserPlus,
  },
  {
    n: '02',
    title: 'Upload Resume',
    desc: 'Drop in your resume and let the AI extract the details.',
    icon: Upload,
  },
  {
    n: '03',
    title: 'AI Analysis',
    desc: 'We evaluate your profile against real career requirements.',
    icon: Sparkles,
  },
  {
    n: '04',
    title: 'Discover Career Paths',
    desc: 'See which careers fit you best, ranked by alignment.',
    icon: Compass,
  },
  {
    n: '05',
    title: 'Identify Skill Gaps',
    desc: 'Know exactly which skills stand between you and the role.',
    icon: Target,
  },
  {
    n: '06',
    title: 'Build Your Roadmap',
    desc: 'Follow a step-by-step plan to close the gap.',
    icon: Route,
  },
];

const features = [
  {
    title: 'Career Intelligence',
    desc: 'Personalized career recommendations ranked by how well they fit your actual profile.',
    icon: Compass,
  },
  {
    title: 'Resume Intelligence',
    desc: 'Automatic extraction of skills, projects and experience, with AI-written strengths and gaps.',
    icon: FileText,
  },
  {
    title: 'Skill Gap Analysis',
    desc: 'A clear, prioritized list of what to learn next for your target career.',
    icon: Target,
  },
  {
    title: 'Personalized Roadmap',
    desc: 'A sequenced learning path from where you are to where you want to be.',
    icon: Map,
  },
  {
    title: 'Job Matching',
    desc: 'Jobs ranked by compatibility, with the exact skills you match and miss.',
    icon: Briefcase,
  },
  {
    title: 'Market Intelligence',
    desc: 'Trending skills, demand shifts and salary context to guide your decisions.',
    icon: TrendingUp,
  },
];

export function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const [closed, setClosed] = useState(false);
  const [feature, setFeature] = useState<number | null>(0);
  useFlight(root);
  const close = () => menu.current?.close();
  return (
    <div className="flight" id="top" ref={root}>
      <header className="flight-nav">
        <a href="#top" className="flight-brand">
          <i />
          CareerAI
        </a>
        <nav aria-label="Main">
          <Link to="/login">Log in</Link>
          <Link to="/signup" className="flight-start magnetic">
            Get started <ArrowRight size={16} />
          </Link>
          <button
            aria-label="Open menu"
            aria-haspopup="dialog"
            onClick={() => menu.current?.showModal()}
          >
            <i />
            <i />
            <i />
          </button>
        </nav>
      </header>
      <dialog ref={menu} className="flight-menu" aria-label="Site menu" data-lenis-prevent>
        <button aria-label="Close menu" onClick={close}>
          <X size={32} />
        </button>
        <nav>
          {[
            ['#top', 'Home'],
            ['#journey', 'How it works'],
            ['#tools', 'Features'],
            ['#start', 'Get started'],
          ].map(([href, label]) => (
            <a key={href} href={href} onClick={close}>
              {label}
              <ArrowRight />
            </a>
          ))}
          <Link to="/login">
            Log in <ArrowRight />
          </Link>
        </nav>
      </dialog>
      <main>
        <div className="flight-track">
          <section className="flight-hero" aria-label="CareerAI launchpad">
            <div className="flight-scene">
              <img
                className="plate"
                src="/flight/plate.jpg"
                width="1920"
                height="1080"
                alt="A young astronaut above the sunlit curve of Earth"
                fetchPriority="high"
              />
              <video className="head" muted playsInline preload="none" aria-hidden="true" />
              <img className="dome" data-closed={closed} src="/flight/dome.jpg" alt="" />
              <button
                className="push"
                aria-label={closed ? 'Open helmet' : 'Close helmet'}
                aria-pressed={closed}
                onClick={() => setClosed((v) => !v)}
              >
                PUSH
                <br />
                ME
              </button>
            </div>
            <div className="flight-copy">
              <p className="flight-label">Your career</p>
              <h1 aria-label="Launchpad">
                {Array.from('LAUNCHPAD', (l, i) => (
                  <span key={i} aria-hidden="true">
                    {l}
                  </span>
                ))}
              </h1>
              <p className="flight-sub">Understand your career. Build your path.</p>
            </div>
            <a className="flight-down" aria-label="Scroll to explore" href="#journey">
              <ArrowDown size={18} /> Scroll to explore
            </a>
            <a className="flight-explore" href="#tools">
              Explore careers <ArrowRight size={18} />
            </a>
          </section>
        </div>
        <section id="journey" className="flight-bound">
          <div className="flight-intro">
            <div>
              <p className="flight-label">The journey</p>
              <h2>How it works</h2>
            </div>
            <p>
              AI-powered career intelligence based on your skills, resume, experience and goals. Six
              steps from a blank profile to a plan you can actually follow.
            </p>
          </div>
          <div className="flight-journey">
            <div className="flight-orbit">
              <div className="flight-planet" />
              <div className="flight-ring">
                <i />
              </div>
              <div className="flight-panel">
                <p className="flight-label">Dashboard preview</p>
                <h3>Backend Developer</h3>
                <div className="flight-stats">
                  {[
                    ['78%', 'Profile'],
                    ['82%', 'Career alignment'],
                    ['12', 'Job matches'],
                  ].map(([n, title]) => (
                    <div key={n}>
                      <b>{n}</b>
                      {title}
                    </div>
                  ))}
                </div>
                <p>
                  Spring Boot <span>55%</span>
                </p>
                <div className="flight-meter">
                  <i />
                </div>
                <small>Java　 SQL　 Docker　 System Design</small>
              </div>
            </div>
            <ol>
              {steps.map(({ n, title, desc, icon: Icon }) => (
                <li key={n}>
                  <div>
                    <Icon size={24} /> {n} / 06
                  </div>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
        <section id="tools" className="flight-bound">
          <p className="flight-label">Explore careers</p>
          <h2>
            Everything your
            <br />
            career decisions need
          </h2>
          {features.map(({ title, desc, icon: Icon }, i) => (
            <div className="flight-row" key={title}>
              <button
                aria-expanded={feature === i}
                aria-controls={'tool' + i}
                onClick={() => setFeature(feature === i ? null : i)}
              >
                <Icon />
                <span>{title}</span>
                <Plus />
              </button>
              <div id={'tool' + i} aria-hidden={feature !== i}>
                <div>
                  <p>{desc}</p>
                </div>
              </div>
            </div>
          ))}
        </section>
        <section id="start" className="flight-end">
          <div className="flight-horizon" />
          <div>
            <p className="flight-label">CareerAI</p>
            <h2>Your next career move starts with knowing where you stand.</h2>
            <p>Create a profile in minutes and get your first career analysis today.</p>
            <Link className="flight-cta magnetic" to="/signup">
              Analyze My Career <ArrowRight size={20} />
            </Link>
            <Link className="flight-more" to="/signup">
              Explore Careers
            </Link>
          </div>
        </section>
      </main>
      <footer>
        © {new Date().getFullYear()} CareerAI. Built for demo purposes.
        <a href="#top">
          Back to top <ArrowUp size={17} />
        </a>
      </footer>
      <div className="flight-pointer" aria-hidden="true" />
    </div>
  );
}
