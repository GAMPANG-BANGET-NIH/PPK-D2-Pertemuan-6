import { useRef, useState } from 'react';
import { router } from 'expo-router';
import { Text, TextInput, View } from 'react-native';
import { useAuth } from '@/context/auth-context';
import { useNetwork } from '@/hooks/use-network';
import { registrationMessage, roleLabel, type RequestedRole } from './registration-model';
import { Action, Choice, FormError, RegistrationPage, styles } from './registration-ui';
import { validateLogin } from './validation';

const offline = 'Anda sedang offline. Periksa koneksi, lalu coba lagi.';

export function RegisterScreen() {
  const { signIn } = useAuth();
  const { isOnline } = useNetwork();
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [resume, setResume] = useState(false), [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const submit = async () => {
    if (lock.current) return;
    const validation = validateLogin(email, password) || (!resume && password.length < 6 ? 'Gunakan minimal 6 karakter untuk kata sandi.' : null);
    if (validation || !isOnline) { setError(validation || offline); return; }
    lock.current = true; setBusy(true); setError(null);
    try {
      const service = await import('@/services/registration');
      if (resume) {
        // Explicit recovery only. Never sign in as a fallback for a duplicate email.
        await service.prepareRegistration(email);
        try { await signIn(email, password); }
        catch (failure) { setError(failure instanceof Error ? failure.message : 'Masuk gagal.'); }
      } else await service.createRegistrationAccount(email, password);
    } catch (failure) { setError(registrationMessage(failure)); }
    finally { lock.current = false; setBusy(false); }
  };
  return <RegistrationPage title={resume ? 'Lanjutkan pendaftaran' : 'Daftar akun'} onBack={() => { if (!lock.current) router.replace('/login'); }}>
    <Text style={styles.text}>{resume ? 'Gunakan email dan kata sandi akun yang sudah dibuat. Anda tidak perlu membuat akun lagi.' : 'Buat akun, lalu ajukan peran Praktikan atau Asprak. Akses praktikum dibuka setelah Aslab menyetujui pengajuan.'}</Text>
    <View style={styles.group}><Text style={styles.label}>Email</Text><TextInput accessibilityLabel="Email" style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" editable={!busy} /></View>
    <View style={styles.group}><Text style={styles.label}>Kata sandi</Text><TextInput accessibilityLabel="Kata sandi" style={styles.input} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete={resume ? 'current-password' : 'new-password'} editable={!busy} onSubmitEditing={() => void submit()} /></View>
    <FormError message={error} />
    <Action label={resume ? 'Masuk dan lanjutkan' : 'Buat akun'} busy={busy} onPress={() => void submit()} />
    <Action label={resume ? 'Buat akun baru' : 'Lanjutkan pendaftaran'} secondary disabled={busy} onPress={() => { setResume(!resume); setPassword(''); setError(null); }} />
  </RegistrationPage>;
}

export function RegistrationStatusScreen() {
  const { registration, signOut } = useAuth();
  const { isOnline } = useNetwork();
  const [name, setName] = useState(''), [role, setRole] = useState<RequestedRole>('praktikan');
  const [busy, setBusy] = useState<'send' | 'exit' | null>(null), [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  if (!registration) return null;
  const draft = registration.status === 'draft';
  const send = async () => {
    if (lock.current || !draft || sent) return;
    if (!name.trim()) { setError('Isi nama lengkap untuk diperiksa Aslab.'); return; }
    if (!isOnline) { setError(offline); return; }
    lock.current = true; setBusy('send'); setError(null);
    try { await (await import('@/services/registration')).sendRegistration(registration.uid, name, role); setSent(true); }
    catch (failure) { setError(registrationMessage(failure)); }
    finally { lock.current = false; setBusy(null); }
  };
  const exit = async () => {
    if (lock.current) return;
    lock.current = true; setBusy('exit'); setError(null);
    try { await signOut(); } catch { setError('Gagal keluar. Silakan coba lagi.'); }
    finally { lock.current = false; setBusy(null); }
  };
  return <RegistrationPage title={draft ? 'Lengkapi pengajuan' : 'Status pendaftaran'}>
    <View style={styles.card}>
      <Text style={styles.heading} accessibilityRole="header">{draft ? 'Akun sudah dibuat' : registration.status === 'pending' ? 'Menunggu verifikasi' : registration.status === 'rejected' ? 'Pengajuan ditolak' : 'Pengajuan disetujui'}</Text>
      <Text style={styles.text}>{registration.email}</Text>
      {!draft && <Text style={styles.label}>{registration.name} · {roleLabel(registration.requestedRole)}</Text>}
      <Text style={styles.text}>{draft ? 'Akses belum aktif. Kirim nama dan peran untuk diverifikasi Aslab.' : registration.status === 'pending' ? 'Aslab sedang memeriksa pengajuan Anda. Anda boleh keluar dan masuk kembali untuk melihat hasilnya.' : registration.status === 'rejected' ? 'Akses praktikum belum diberikan. Hubungi Aslab jika pengajuan perlu dikoreksi.' : 'Profil sedang dimuat. Jika beranda belum terbuka, keluar lalu masuk kembali.'}</Text>
    </View>
    {draft && <>
      <View style={styles.group}><Text style={styles.label}>Nama lengkap</Text><TextInput style={styles.input} accessibilityLabel="Nama lengkap" value={name} onChangeText={setName} maxLength={80} autoComplete="name" editable={!busy && !sent} /></View>
      <View style={styles.group}><Text style={styles.label}>Peran yang diajukan</Text><View accessibilityRole="radiogroup" style={styles.row}>
        {(['praktikan', 'asprak'] as const).map(value => <Choice key={value} label={roleLabel(value)} selected={role === value} onPress={() => setRole(value)} disabled={!!busy || sent} />)}
      </View></View>
    </>}
    <FormError message={error} />
    {draft && <Action label={sent ? 'Pengajuan terkirim' : 'Kirim pengajuan'} busy={busy === 'send'} disabled={!!busy || sent} onPress={() => void send()} />}
    <Action label="Keluar" secondary busy={busy === 'exit'} disabled={!!busy} onPress={() => void exit()} />
  </RegistrationPage>;
}
