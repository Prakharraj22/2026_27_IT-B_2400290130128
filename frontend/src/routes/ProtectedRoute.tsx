import { type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { DashboardLayout } from '../components/layout/DashboardLayout';

export function ProtectedRoute({ children, standalone }: { children: ReactNode; standalone?: boolean }) {
  const { isAuthenticated } = useApp();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (standalone) return <>{children}</>;
  return <DashboardLayout>{children}</DashboardLayout>;
}
