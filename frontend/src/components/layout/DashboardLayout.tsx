import { useLocation } from 'react-router-dom';
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { Sidebar } from './Sidebar';
import { MobileNav } from './MobileNav';
import { AIAssistant } from '../ai/AIAssistant';

export function DashboardLayout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [pathname]);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="orbit-shell flex min-h-screen" data-page={pathname.split('/')[1]}>
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      <div className="flex min-w-0 min-h-screen flex-1 flex-col">
        <MobileNav />
        <main key={pathname} className="orbit-content mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
      <AIAssistant />
    </div>
  );
}
