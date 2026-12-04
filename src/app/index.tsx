import { Redirect, type Href } from 'expo-router';
import { useAuth } from '@/context/auth-context';
import { homeForRole } from '@/lib/route-policy';

export default function HomePage() {
  const { user, loading, registration } = useAuth();
  if (loading) return null;
  return <Redirect href={(user ? homeForRole(user.role) : registration ? '/status-pendaftaran' : '/login') as Href} />;
}
