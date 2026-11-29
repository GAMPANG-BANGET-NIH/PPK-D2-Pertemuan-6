import { useAuth } from '../context/auth-context';
import TagihanScreen from '../features/tagihan';

export default function TagihanPage() {
  const { user } = useAuth();
  return <TagihanScreen user={user} />;
}
