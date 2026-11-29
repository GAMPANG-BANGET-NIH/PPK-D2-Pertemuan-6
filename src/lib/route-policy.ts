import type { Role } from '../types';

export function homeForRole(role: Role): '/asisten' | '/praktikan' | '/aslab' {
  if (role === 'asprak') return '/asisten';
  if (role === 'aslab') return '/aslab';
  return '/praktikan';
}

export function redirectFor(
  role: Role | null,
  path: string,
): '/login' | '/asisten' | '/praktikan' | '/aslab' | null {
  if (!role) return path === '/login' ? null : '/login';
  const allowedByRole: Record<Role, string[]> = {
    asprak: ['/asisten', '/kelola', '/rekap', '/pindah-kelas', '/asisten-izin', '/laboratorium', '/asprak-sesi'],
    aslab: ['/aslab', '/aslab-lab', '/aslab-bulk', '/aslab-dashboard'],
    praktikan: ['/praktikan', '/izin', '/presensi-lokasi', '/maps', '/tagihan', '/riwayat-pembayaran'],
  };
  return allowedByRole[role].includes(path) ? null : homeForRole(role);
}
