import { useMemo } from 'react';
import { useAuth } from '../context/auth-context';
import AslabBulkScreen from '../features/aslab-bulk';
import { aslabLaboratories } from '../services/aslab-sources';

export default function AslabBulkRoute() {
  const { user } = useAuth();
  const uid = user?.role === 'aslab' ? user.uid : null;
  const source = useMemo(() => uid ? aslabLaboratories(uid) : null, [uid]);
  return <AslabBulkScreen subscribeLaboratories={source} scopeKey={uid} />;
}