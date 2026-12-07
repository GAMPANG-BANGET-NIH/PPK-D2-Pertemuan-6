import { useMemo } from 'react';
import { useAuth } from '../context/auth-context';
import AslabDashboardScreen from '../features/aslab-dashboard';
import { aslabDashboard } from '../services/aslab-sources';

export default function AslabDashboardRoute() {
  const { user } = useAuth();
  const uid = user?.role === 'aslab' ? user.uid : null;
  const source = useMemo(() => uid ? aslabDashboard(uid) : null, [uid]);
  return <AslabDashboardScreen key={uid} subscribe={source} />;
}