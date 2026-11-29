import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redirectFor } from './route-policy.ts';

test('guest cannot enter any protected route', () => {
  for (const path of ['/', '/asisten', '/praktikan', '/aslab', '/explore', '/izin', '/tagihan']) {
    assert.equal(redirectFor(null, path), '/login');
  }
  assert.equal(redirectFor(null, '/login'), null);
});

test('role controls routes, never route parameters', () => {
  for (const path of ['/asisten', '/kelola', '/rekap', '/pindah-kelas', '/asisten-izin', '/asprak-sesi']) {
    assert.equal(redirectFor('asprak', path), null);
    assert.equal(redirectFor('praktikan', path), '/praktikan');
    assert.equal(redirectFor('aslab', path), '/aslab');
  }
  for (const path of ['/praktikan', '/izin', '/presensi-lokasi', '/maps', '/tagihan', '/riwayat-pembayaran']) {
    assert.equal(redirectFor('praktikan', path), null);
    assert.equal(redirectFor('asprak', path), '/asisten');
    assert.equal(redirectFor('aslab', path), '/aslab');
  }
  for (const path of ['/aslab', '/aslab-lab', '/aslab-bulk', '/aslab-dashboard']) {
    assert.equal(redirectFor('aslab', path), null);
    assert.equal(redirectFor('asprak', path), '/asisten');
    assert.equal(redirectFor('praktikan', path), '/praktikan');
  }
  for (const path of ['/', '/login', '/explore', '/unknown']) {
    assert.equal(redirectFor('asprak', path), '/asisten');
    assert.equal(redirectFor('praktikan', path), '/praktikan');
    assert.equal(redirectFor('aslab', path), '/aslab');
  }
});
