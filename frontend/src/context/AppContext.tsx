import { resetNotificationState } from '../services/api/notificationApi';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User, NotificationItem } from '../types';
import { getProfile } from '../services/api/profileApi';
import { getNotifications, markAsRead as apiMarkAsRead, markAllAsRead as apiMarkAllAsRead } from '../services/api/notificationApi';
import { SESSION_KEY, hasAuthTokens, setSessionExpiredHandler } from '../services/api/client';
import { logout as apiLogout } from '../services/api/authApi';

interface AppContextValue {
  user: User | null;
  isAuthenticated: boolean;
  login: (user: User) => void;
  logout: () => void;
  notifications: NotificationItem[];
  unreadCount: number;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  refreshNotifications: () => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => hasAuthTokens());
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    // Lets the API client force a logout when token refresh fails (e.g. the
    // refresh token was revoked or expired), without client.ts depending on
    // this context or the router.
    setSessionExpiredHandler(() => logout());
  }, []);

  useEffect(() => {
    if (!isAuthenticated || user) return;
    // Guards against a rapid login -> logout (or login -> different login)
    // where this fetch resolves after the auth state has already moved on —
    // without this, a stale profile response could overwrite the current
    // user, or repopulate `user` right after a logout cleared it.
    let ignore = false;
    getProfile()
      .then((u) => {
        if (!ignore) setUser(u);
      })
      .catch(() => {
        if (!ignore) setFailed(true);
      });

    return () => {
      ignore = true;
    };
  }, [isAuthenticated, user, retry]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    getNotifications().then(items => { if (active) setNotifications(items); });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === null || event.key === SESSION_KEY) {
        window.location.reload();
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const refreshNotifications = () => {
    getNotifications().then(setNotifications);
  };

  const login = (u: User) => {
    // Tokens are already stored by authApi.login/signup before this is called.
    setUser(u);
    setIsAuthenticated(true);
  };

  const logout = () => {
    resetNotificationState();
    setFailed(false);
    setNotifications([]);
    setUser(null);
    setIsAuthenticated(false);
    apiLogout().catch(() => undefined);
  };

  const markAsRead = (id: string) => {
    apiMarkAsRead(id).then(setNotifications);
  };

  const markAllAsRead = () => {
    apiMarkAllAsRead().then(setNotifications);
  };

  if (isAuthenticated && !user) {
    return <main className="p-8" role="status">
      {failed ? <>Could not load your profile. <button onClick={() => {
        setFailed(false);
        setRetry(n => n + 1);
      }}>Retry</button> <button onClick={logout}>Sign out</button></> : 'Loading profile...'}
    </main>;
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AppContext.Provider
      value={{ user, isAuthenticated, login, logout, notifications, unreadCount, markAsRead, markAllAsRead, refreshNotifications }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
