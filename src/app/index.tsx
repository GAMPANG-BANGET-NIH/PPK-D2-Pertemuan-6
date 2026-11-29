import { Redirect, type Href } from 'expo-router';
import { useAuth } from '@/context/auth-context';
import { homeForRole } from '@/lib/route-policy';

export default function HomePage() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <Redirect href={(!user ? '/login' : homeForRole(user.role)) as Href} />;
}
