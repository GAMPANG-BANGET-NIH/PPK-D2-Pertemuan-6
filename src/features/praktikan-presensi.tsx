
import { useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { Derived, Palette, Shape, StatusColors } from '../constants/design';
import { usePresensi } from '../hooks/use-presensi';
import type { AppUser, Session } from '../types';

type Props = {
  user: AppUser | null;
};

type SessionStatusValue = Session['status'];

/** Chip status sesi — bentuk pil dengan ikon simbol (DESIGN.md Bab 7.2). */
const STATUS_CHIP: Record<SessionStatusValue, { bg: string; fg: string; symbol: string; label: string }> = {
  dibuka: { bg: Palette.orange, fg: '#FFFFFF', symbol: '✓', label: 'Dibuka' },
  belum_dibuka: { bg: StatusColors.belumHadir.bg, fg: Palette.navy, symbol: '○', label: 'Belum dibuka' },
  ditutup: { bg: StatusColors.alpa.bg, fg: Palette.navy, symbol: '■', label: 'Ditutup' },
};

export default function PraktikanPresensi({ user }: Props) {
  const {
    sessions,
    attendance,
    loading,
    submitting,
    error,
    attend,
  } = usePresensi(user);

  const [selectedSessionId, setSelectedSessionId] =
    useState<string | null>(null);

  const [successMessage, setSuccessMessage] =
    useState<string | null>(null);

  const selectedSession =
    sessions.find((s) => s.id === selectedSessionId) ?? null;

  const hasAttended = (sessionId: string) =>
    attendance.some((item) => item.sessionId === sessionId);

  const handleAttendance = async (session: Session) => {
    if (submitting || hasAttended(session.id)) return;

    setSuccessMessage(null);

    const successful = await attend(session);

    if (successful) {
      setSuccessMessage(
        `Presensi ${session.title} berhasil dicatat.`
      );
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
    >
      <Text style={styles.title}>Presensi Praktikum</Text>
      <Text style={styles.subtitle}>
        Daftar sesi dan riwayat kehadiran
      </Text>

      {!user && (
        <View style={[styles.notice, { backgroundColor: Derived.skyTint }]}>
          <Text style={styles.noticeText}>
            Silakan login untuk melihat presensi.
          </Text>
        </View>
      )}

      {loading && <ActivityIndicator color={Palette.orange} />}

      {error && (
        <View style={[styles.notice, { backgroundColor: Derived.navyTint }]}>
          <Text style={styles.noticeText}>{error}</Text>
        </View>
      )}

      {successMessage && (
        <View style={[styles.notice, { backgroundColor: Derived.orangeTint }]}>
          <Text style={styles.noticeText}>{successMessage}</Text>
        </View>
      )}

      <Text style={styles.sectionTitle}>Sesi Praktikum</Text>

      {!loading && user && sessions.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>Belum ada sesi untuk kelasmu.</Text>
        </View>
      )}

      {sessions.map((session) => {
        const attended = hasAttended(session.id);
        const enabled =
          !!user &&
          session.status === 'dibuka' &&
          !attended &&
          !submitting &&
          !loading;
        const chip = STATUS_CHIP[session.status];

        return (
          <View
            key={session.id}
            style={[styles.card, session.status === 'dibuka' && styles.cardAccent]}
          >
            <Pressable onPress={() => setSelectedSessionId(session.id)}>
              <View style={styles.cardHeader}>
                <Text style={styles.sessionTitle}>
                  {session.title}
                </Text>
                <View style={[styles.chip, { backgroundColor: chip.bg }]}>
                  <Text style={[styles.chipText, { color: chip.fg }]}>
                    {chip.symbol} {chip.label}
                  </Text>
                </View>
              </View>
              <Text style={styles.detail}>
                {session.date} · {session.startTime} – {session.endTime}
              </Text>
              {selectedSession?.id === session.id && (
                <Text style={[styles.detail, styles.detailStrong]}>
                  Sesi ini dipilih
                </Text>
              )}
            </Pressable>

            <Pressable
              disabled={!enabled}
              onPress={() => handleAttendance(session)}
              style={[
                styles.button,
                !enabled && styles.disabledButton,
              ]}
            >
              <Text style={[styles.buttonText, !enabled && styles.buttonTextDisabled]}>
                {attended
                  ? 'Sudah Presensi'
                  : submitting
                    ? 'Memproses…'
                    : session.status === 'dibuka'
                      ? 'Lakukan Presensi'
                      : 'Presensi Belum Tersedia'}
              </Text>
            </Pressable>
          </View>
        );
      })}

      <Text style={styles.sectionTitle}>Riwayat Presensi</Text>

      {attendance.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>Belum ada riwayat presensi.</Text>
        </View>
      ) : (
        attendance.map((record) => {
          const session = sessions.find(
            (item) => item.id === record.sessionId
          );

          return (
            <View key={record.sessionId} style={[styles.card, styles.historyCard]}>
              <Text style={styles.sessionTitle}>
                {session?.title ?? record.sessionId}
              </Text>
              <Text style={styles.detail}>
                {record.attendedAt
                  ? record.attendedAt.toLocaleString('id-ID')
                  : 'Waktu belum tersedia'}
              </Text>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  container: {
    padding: 16,
    paddingBottom: 50,
    gap: 12,
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '600',
    color: '#1D2A6F',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: '#6A72A0',
  },
  sectionTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: '#1D2A6F',
    marginTop: 8,
  },
  /** Kartu sesi (DESIGN.md 7.3 CardAccent): radius 12 + bar aksen kiri 4dp orange. */
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#EDEEF3',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 4,
  },
  cardAccent: { borderLeftWidth: 4, borderLeftColor: '#FF4F20' },
  historyCard: { borderLeftWidth: 4, borderLeftColor: '#DDE0EE' },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  sessionTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    color: '#1D2A6F',
    flexShrink: 1,
  },
  /** Chip status pil (Bab 7.2): teks bold ≥11sp agar lolos kontras di orange. */
  chip: {
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  chipText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
  detail: {
    fontSize: 13,
    lineHeight: 18,
    color: '#6A72A0',
    marginTop: 4,
  },
  detailStrong: {
    color: '#1D2A6F',
    fontWeight: '600',
  },
  /** Tombol aksi utama: pil orange, teks bold 14sp (Bab 7.1). */
  button: {
    backgroundColor: '#FF4F20',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 999,
    marginTop: 12,
    alignItems: 'center',
    minHeight: 44,
  },
  disabledButton: {
    backgroundColor: '#EDEEF3',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
  },
  buttonTextDisabled: {
    color: '#A5AAC5',
  },
  notice: {
    padding: 12,
    borderRadius: Shape.radiusInput,
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 18,
    color: '#1D2A6F',
  },
  empty: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#A5AAC5',
    borderRadius: 16,
    padding: 16,
    backgroundColor: '#FFFFFF',
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 18,
    color: '#6A72A0',
    textAlign: 'center',
  },
});
