import { useMemo } from 'react';
import { useAuth } from '../context/auth-context';
import AslabLabScreen from '../features/aslab-lab';
import { aslabLaboratories } from '../services/aslab-sources';

export default function AslabLabPage() {
  const { user } = useAuth();
  const uid = user?.role === 'aslab' ? user.uid : null;
  const source = useMemo(() => uid ? aslabLaboratories(uid) : null, [uid]);
  return <AslabLabScreen subscribeLaboratories={source} scopeKey={uid} />;
}