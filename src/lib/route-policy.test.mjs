import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redirectFor } from './route-policy.ts';

test('guest cannot enter any protected route', () => {
  for (const path of ['/', '/asisten', '/praktikan', '/aslab', '/maps', '/pindah-kelas', '/izin', '/tagihan']) {
    assert.equal(redirectFor(null, path), '/login');
  }
  assert.equal(redirectFor(null, '/login'), null);
});

test('registration routes never grant a dashboard to a pending identity', () => {
  assert.equal(redirectFor(null, '/daftar'), null);
  for (const path of ['/login', '/daftar', '/aslab-verifikasi', '/asisten', '/praktikan', '/']) {
    assert.equal(redirectFor(null, path, true), '/status-pendaftaran');
  }
  assert.equal(redirectFor(null, '/status-pendaftaran', true), null);
  assert.equal(redirectFor(null, '/status-pendaftaran'), '/login');
  assert.equal(redirectFor('aslab', '/aslab-verifikasi'), null);
  for (const [role, home] of [['asprak', '/asisten'], ['praktikan', '/praktikan']]) {
    assert.equal(redirectFor(role, '/aslab-verifikasi'), home);
  }
});

test('role controls routes, never route parameters', () => {
  for (const path of ['/asisten', '/kelola', '/rekap', '/asisten-izin', '/asprak-sesi']) {
    assert.equal(redirectFor('asprak', path), null);
    assert.equal(redirectFor('praktikan', path), '/praktikan');
    assert.equal(redirectFor('aslab', path), '/aslab');
  }
  for (const path of ['/pindah-kelas', '/laboratorium']) {
    assert.equal(redirectFor('asprak', path), '/asisten');
    assert.equal(redirectFor('praktikan', path), '/praktikan');
    assert.equal(redirectFor('aslab', path), '/aslab');
  }
  for (const path of ['/praktikan', '/izin', '/presensi-lokasi', '/tagihan', '/riwayat-pembayaran']) {
    assert.equal(redirectFor('praktikan', path), null);
    assert.equal(redirectFor('asprak', path), '/asisten');
    assert.equal(redirectFor('aslab', path), '/aslab');
  }
  assert.equal(redirectFor('praktikan', '/maps'), null);
  assert.equal(redirectFor('asprak', '/maps'), null);
  assert.equal(redirectFor('aslab', '/maps'), null);
  for (const path of ['/aslab', '/aslab-lab', '/aslab-bulk', '/aslab-dashboard']) {
    assert.equal(redirectFor('aslab', path), null);
    assert.equal(redirectFor('asprak', path), '/asisten');
    assert.equal(redirectFor('praktikan', path), '/praktikan');
  }
  for (const path of ['/', '/login', '/pindah-kelas', '/unknown']) {
    assert.equal(redirectFor('asprak', path), '/asisten');
    assert.equal(redirectFor('praktikan', path), '/praktikan');
    assert.equal(redirectFor('aslab', path), '/aslab');
  }
});
