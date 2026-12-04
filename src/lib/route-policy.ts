import type { Role } from '../types';

export function homeForRole(role: Role): '/asisten' | '/praktikan' | '/aslab' {
  if (role === 'asprak') return '/asisten';
  if (role === 'aslab') return '/aslab';
  return '/praktikan';
}

export function redirectFor(
  role: Role | null,
  path: string,
  registering = false,
): '/login' | '/asisten' | '/praktikan' | '/aslab' | '/status-pendaftaran' | null {
  if (!role && registering) return path === '/status-pendaftaran' ? null : '/status-pendaftaran';
  if (!role) return path === '/login' || path === '/daftar' ? null : '/login';
  const allowedByRole: Record<Role, string[]> = {
    asprak: ['/asisten', '/kelola', '/rekap', '/pindah-kelas', '/asisten-izin', '/laboratorium', '/asprak-sesi'],
    aslab: ['/aslab', '/aslab-lab', '/aslab-bulk', '/aslab-dashboard', '/aslab-verifikasi'],
    praktikan: ['/praktikan', '/izin', '/presensi-lokasi', '/maps', '/tagihan', '/riwayat-pembayaran'],
  };
  return allowedByRole[role].includes(path) ? null : homeForRole(role);
}
