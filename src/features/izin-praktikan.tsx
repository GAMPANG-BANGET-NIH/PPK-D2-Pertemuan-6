import { useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { Action, FieldRow, StatusPill, SurfaceCard, UI, sheet } from '../components/presensi-ui';
import { RoleScreen } from '../components/role-screen';
import { longDate } from '../components/month-calendar';
import { useIzin } from '../hooks/use-izin';
import type { AppUser, Session } from '../types';

type Props = { user: AppUser | null; session: Session | null; onChangeSession?: () => void };
const statusText = { menunggu: 'Menunggu', disetujui: 'Disetujui', ditolak: 'Ditolak' };

export default function IzinPraktikan({ user, session, onChangeSession }: Props) {
  const [reason, setReason] = useState('');
  const {
    permission,
    permissions,
    loading,
    submitting,
    isOnline = true,
    error,
    loadError,
    retry,
    requestPermission,
  } = useIzin(user, session);
  const length = reason.trim().length;
  const valid = length >= 10 && length <= 300;
  const canSubmit =
  Boolean(
    user?.uid &&
    user?.role === 'praktikan' &&
    user?.classId &&
    session?.id &&
    session.classId === user.classId &&
    session.status !== 'ditutup'
  ) &&
  isOnline &&
  valid &&
  !permission &&
  !loading &&
  !submitting;

  async function handleSubmit() {
    if (!canSubmit) return;
    if (await requestPermission(reason)) setReason('');
  }

  return <RoleScreen role="praktikan" title="Ajukan izin" active="jadwal" back={onChangeSession ?? true}>
    <FieldRow label="Sesi" value={session ? `${session.title} · ${longDate(session.date)} · ${session.startTime}` : 'Belum ada sesi dipilih'} />
    {onChangeSession && (
      <Action title="← Ganti Sesi" secondary onPress={onChangeSession} />
    )}
    {!isOnline && (
      <Text accessibilityRole="alert" style={sheet.alert}>
        Perangkat sedang offline. Pengajuan izin sementara dinonaktifkan.
      </Text>
    )}
    <View style={sheet.panel}><Text style={sheet.label}>Alasan izin</Text>
      <TextInput accessibilityLabel="Alasan izin" multiline maxLength={300} placeholder="Tulis alasan ketidakhadiran" placeholderTextColor={UI.inkMuted}
        style={{minHeight:64,color:UI.ink,fontSize:15,textAlignVertical:'top'}} value={reason} onChangeText={setReason} editable={!submitting && !permission && isOnline} />
      <Text style={sheet.note}>{length}/300 karakter · minimal 10</Text>
    </View>
    {!user && <Text style={sheet.note}>Silakan login sebagai praktikan.</Text>}
    {session?.status === 'ditutup' && <Text style={sheet.alert}>Sesi sudah ditutup.</Text>}
    {loading && <ActivityIndicator color={UI.primary} />}
    {!!error && <Text accessibilityRole="alert" style={sheet.alert}>{error}</Text>}
    {!!loadError && retry && <Action title="Coba lagi" secondary onPress={retry} />}
    {permission && <View style={{alignSelf:'flex-start'}}><StatusPill label={statusText[permission.status]} tone={permission.status === 'menunggu'?'warning':permission.status === 'disetujui'?'success':'danger'} /></View>}
    <Action title={permission ? 'Izin sudah diajukan' : 'Kirim pengajuan'} disabled={!canSubmit} busy={submitting} onPress={handleSubmit} />
    <Text style={sheet.heading}>Riwayat pengajuan</Text>
    {!loading && !permissions.length && <Text style={sheet.note}>Belum ada riwayat pengajuan izin.</Text>}
    {permissions.map(item => <SurfaceCard key={item.id} icon="doc" title={item.sessionTitle} subtitle={[item.reason, item.createdAt?.toLocaleString('id-ID') ?? 'Menunggu sinkronisasi',item.aiResult?.status === 'predicted' && item.aiResult.label ? `Sentimen: ${item.aiResult.label} (info pendukung)` : 'Klasifikasi tidak tersedia'].join(' · ')} pillLabel={statusText[item.status]} pillTone={item.status === 'menunggu'?'warning':item.status === 'disetujui'?'success':'danger'} />)}
  </RoleScreen>;
}
