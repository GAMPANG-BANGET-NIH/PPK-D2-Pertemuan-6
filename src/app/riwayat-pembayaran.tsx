import { useAuth } from '../context/auth-context';
import RiwayatPembayaranScreen from '../features/riwayat-pembayaran';

export default function RiwayatPembayaranPage() {
  const { user } = useAuth();
  return <RiwayatPembayaranScreen user={user} />;
}
