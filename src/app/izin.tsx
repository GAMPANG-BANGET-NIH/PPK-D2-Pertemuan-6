import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';

import { longDate } from '../components/month-calendar';
import { Action, SurfaceCard, UI, sheet } from '../components/presensi-ui';
import { RoleScreen } from '../components/role-screen';
import { useAuth } from '../context/auth-context';
import IzinPraktikan from '../features/izin-praktikan';
import { usePresensi } from '../hooks/use-presensi';
import type { SessionStatus } from '../types';

const statusLabels: Record<SessionStatus, string> = {
  belum_dibuka: '○ Belum Dibuka',
  dibuka: '● Dibuka',
  ditutup: '■ Ditutup',
};

export default function IzinPage() {
  const { sessionId } = useLocalSearchParams<{
    sessionId?: string | string[];
  }>();
  const initialSessionId = Array.isArray(sessionId) ? sessionId[0] : sessionId;
  const [pickedSessionId, setPickedSessionId] = useState<string | null>(null);

  const { user, loading: authLoading } = useAuth();
  const {
    sessions,
    loading: sessionsLoading,
    error,
    retry,
  } = usePresensi(user?.role === 'praktikan' ? user : null);

  const activeSessionId = initialSessionId || pickedSessionId;
  const selectedSession =
    sessions.find((session) => session.id === activeSessionId) ?? null;

  if (authLoading || (user?.role === 'praktikan' && sessionsLoading)) {
    return (
      <RoleScreen role="praktikan" title="Pilih Sesi Izin" active="jadwal" back>
        <ActivityIndicator color={UI.primary} accessibilityLabel="Memuat sesi praktikum" />
        <Text style={sheet.note}>Memuat sesi praktikum...</Text>
      </RoleScreen>
    );
  }

  if (!user) {
    return (
      <RoleScreen role="praktikan" title="Pilih Sesi Izin" active="jadwal" back>
        <Text style={sheet.note}>Silakan login untuk mengajukan izin.</Text>
      </RoleScreen>
    );
  }

  if (user.role !== 'praktikan') {
    return (
      <RoleScreen role={user.role} title="Izin Praktikum" active="home" back>
        <Text style={sheet.note}>Halaman ini hanya tersedia untuk praktikan.</Text>
      </RoleScreen>
    );
  }

  if (error) {
    return (
      <RoleScreen role="praktikan" title="Pilih Sesi Izin" active="jadwal" back>
        <Text accessibilityRole="alert" style={sheet.alert}>
          {error}
        </Text>
        {retry && <Action title="Coba lagi" secondary onPress={retry} />}
      </RoleScreen>
    );
  }

  if (!selectedSession) {
    return (
      <RoleScreen role="praktikan" title="Pilih Sesi Izin" active="jadwal" back>
        <Text style={sheet.heading}>Pilih Sesi Praktikum</Text>
        <Text style={sheet.note}>
          {initialSessionId
            ? 'Sesi praktikum yang dipilih tidak ditemukan. Pilih sesi kelas Anda di bawah ini.'
            : 'Pilih sesi praktikum yang ingin Anda ajukan izinnya.'}
        </Text>

        {sessions.length === 0 ? (
          <Text style={sheet.note}>Belum ada sesi praktikum untuk kelas Anda.</Text>
        ) : (
          sessions.map((session) => (
            <SurfaceCard
              key={session.id}
              icon="calendar"
              title={session.title}
              subtitle={`${longDate(session.date)} · ${session.startTime}–${session.endTime} · ${session.classId}`}
              pillLabel={statusLabels[session.status]}
              pillTone={
                session.status === 'dibuka'
                  ? 'success'
                  : session.status === 'ditutup'
                    ? 'neutral'
                    : 'info'
              }
              onPress={() => setPickedSessionId(session.id)}
            />
          ))
        )}
      </RoleScreen>
    );
  }

  return (
    <IzinPraktikan
      user={user}
      session={selectedSession}
      onChangeSession={!initialSessionId ? () => setPickedSessionId(null) : undefined}
    />
  );
}
