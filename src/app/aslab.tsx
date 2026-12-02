import { useMemo } from 'react';
import { useAuth } from '../context/auth-context';
import AslabScreen from '../features/aslab-home';
import { aslabLaboratories } from '../services/aslab-sources';

export default function AslabPage() {
  const { user } = useAuth();
  const uid = user?.role === 'aslab' ? user.uid : null;
  const source = useMemo(() => uid ? aslabLaboratories(uid) : null, [uid]);
  return <AslabScreen subscribeLaboratories={source} scopeKey={uid} />;
}