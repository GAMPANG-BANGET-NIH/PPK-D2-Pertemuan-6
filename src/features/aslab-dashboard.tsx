import { type Href, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';

import {
  Action,
  Chips,
  Metrics,
  SurfaceCard,
  UI,
  sheet,
  type StatusTone,
} from '../components/presensi-ui';
import { RoleScreen } from '../components/role-screen';
import { useAuth } from '../context/auth-context';
import { useDashboard, type DashboardSubscription } from '../hooks/use-dashboard';
import { useNetwork } from '../hooks/use-network';

const money = (n: number) => `Rp${n.toLocaleString('id-ID')}`;
const DAY_NAMES = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
] as const;

function dayLabel(dayOfWeek: number): string {
  return DAY_NAMES[dayOfWeek - 1] ?? `Hari ke-${dayOfWeek}`;
}

function labStatusPill(status: 'aktif' | 'nonaktif' | 'berlangsung'): {
  label: string;
  tone: StatusTone;
} {
  if (status === 'berlangsung') return { label: '● Berlangsung', tone: 'success' };
  if (status === 'aktif') return { label: '● Aktif', tone: 'info' };
  return { label: '■ Nonaktif', tone: 'neutral' };
}

function formatLabLocation(lat: number | null, lon: number | null, radius: number | null): string {
  if (lat == null || lon == null || radius == null) {
    return 'Lokasi belum diatur';
  }
  return `${lat.toFixed(5)}, ${lon.toFixed(5)} · Radius ${radius} m`;
}

export default function AslabDashboardScreen({
  subscribe = null,
}: {
  subscribe?: DashboardSubscription | null;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { isOnline } = useNetwork();
  const [section, setSection] = useState<'main' | 'schedules' | 'history' | 'fines' | 'labs'>('main');
  const allowed = user?.role === 'aslab';
  const { data, available, loading, error, filter, setFilter, dateRange, retry } =
    useDashboard(subscribe, allowed);

  if (!allowed) {
    return <Text style={sheet.note}>Dashboard hanya tersedia bagi Aslab.</Text>;
  }

  const title = {
    main: 'Dashboard',
    schedules: 'Jadwal praktikum',
    history: 'Riwayat aktivitas',
    fines: 'Agregasi denda',
    labs: 'Monitoring laboratorium',
  }[section];

  const labNameMap = new Map(
    (data?.laboratories ?? []).map(({ laboratory }) => [laboratory.id, laboratory]),
  );

  return (
    <RoleScreen
      role="aslab"
      active="dashboard"
      title={title}
      back={section === 'main' ? undefined : () => setSection('main')}
    >
      <Chips
        value={filter}
        onChange={setFilter}
        items={[
          { key: 'hari', label: 'Hari' },
          { key: 'minggu', label: 'Minggu' },
          { key: 'bulan', label: 'Bulan' },
        ]}
      />
      <Text style={sheet.note}>
        Periode: {dateRange.startDate} — {dateRange.endDate} (WIB)
      </Text>
      {!isOnline && (
        <Text style={sheet.alert}>
          Perangkat offline. Data yang tampil mungkin belum terbaru.
        </Text>
      )}
      {!available ? (
        <Text style={sheet.note}>Sumber data belum terhubung.</Text>
      ) : loading ? (
        <ActivityIndicator color={UI.primary} accessibilityLabel="Memuat dashboard" />
      ) : error ? (
        <>
          <Text accessibilityRole="alert" style={sheet.alert}>
            {error}
          </Text>
          <Action title="Coba lagi" secondary onPress={retry} />
        </>
      ) : (
        data && (
          <>
            {section === 'main' && (
              <>
                <Metrics
                  items={[
                    ['Laboratorium', data.totalLaboratories],
                    ['Praktikan', data.totalPraktikan ?? '—'],
                    ['Berlangsung', data.ongoingSessions],
                  ]}
                />

                <Text style={sheet.heading}>Kegiatan Berlangsung & Berikutnya</Text>
                {data.laboratories.flatMap((item) => [
                  ...item.berlangsung.map((session) => ({
                    kind: 'ongoing' as const,
                    item,
                    session,
                  })),
                  ...(item.berikutnya
                    ? [{ kind: 'upcoming' as const, item, session: item.berikutnya }]
                    : []),
                ]).map(({ kind, item, session }) => (
                  <SurfaceCard
                    key={`${item.laboratory.id}-${session.id}`}
                    icon="calendar"
                    title={`${session.title} · ${item.laboratory.name}`}
                    subtitle={[
                      `${session.date} · ${session.startTime}–${session.endTime}`,
                      formatLabLocation(
                        item.laboratory.latitude,
                        item.laboratory.longitude,
                        item.laboratory.radiusMeters,
                      ),
                    ].join(' · ')}
                    pillLabel={kind === 'ongoing' ? '● Berlangsung' : '○ Berikutnya'}
                    pillTone={kind === 'ongoing' ? 'success' : 'info'}
                    onPress={() =>
                      router.push({
                        pathname: '/maps',
                        params: { labId: item.laboratory.id },
                      } as Href)
                    }
                  />
                ))}

                {!data.ongoingSessions && !data.upcomingSessions.length && (
                  <Text style={sheet.note}>
                    Tidak ada sesi berlangsung atau terjadwal berikutnya saat ini.
                  </Text>
                )}

                <Text style={sheet.heading}>Ringkasan Operasional</Text>
                <SurfaceCard
                  icon="calendar"
                  title="Jadwal praktikum & mendatang"
                  subtitle={`${data.schedules.length} jadwal mingguan · ${data.upcomingSessions.length} sesi mendatang`}
                  onPress={() => setSection('schedules')}
                />
                <SurfaceCard
                  icon="lab"
                  title="Monitoring laboratorium"
                  subtitle={`${data.activeLaboratories} aktif · ${data.inactiveLaboratories} nonaktif`}
                  onPress={() => setSection('labs')}
                />
                <SurfaceCard
                  icon="doc"
                  title="Riwayat aktivitas"
                  subtitle={`${data.activityHistory.length} sesi selesai dalam periode ini`}
                  onPress={() => setSection('history')}
                />
                <SurfaceCard
                  icon="wallet"
                  title="Agregasi keuangan denda"
                  subtitle={
                    data.fines
                      ? `${data.fines.totalCount} tagihan · ${money(data.fines.totalAmount)} (Dibayar ${money(data.fines.paidAmount)})`
                      : 'Data agregat belum tersedia'
                  }
                  onPress={() => setSection('fines')}
                />
                <SurfaceCard
                  icon="pin"
                  title="Peta Laboratorium"
                  subtitle="Pantau posisi marker, radius presensi, dan aktivitas lab"
                  onPress={() => router.push('/maps' as Href)}
                />
              </>
            )}

            {section === 'schedules' && (
              <>
                <Text style={sheet.heading}>
                  Sesi Mendatang ({data.upcomingSessions.length})
                </Text>
                {data.upcomingSessions.length ? (
                  data.upcomingSessions.map((session) => {
                    const lab = session.labId ? labNameMap.get(session.labId) : undefined;
                    return (
                      <SurfaceCard
                        key={session.id}
                        icon="calendar"
                        title={session.title}
                        subtitle={[
                          lab?.name ?? session.labId ?? 'Lab tidak diketahui',
                          session.classId,
                          `${session.date} · ${session.startTime}–${session.endTime}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        pillLabel="○ Belum dibuka"
                        pillTone="info"
                      />
                    );
                  })
                ) : (
                  <Text style={sheet.note}>Belum ada sesi mendatang.</Text>
                )}

                <Text style={sheet.heading}>
                  Jadwal Mingguan Lab ({data.schedules.length})
                </Text>
                {data.schedules.length ? (
                  data.schedules.map((schedule) => {
                    const lab = schedule.labId ? labNameMap.get(schedule.labId) : undefined;
                    return (
                      <SurfaceCard
                        key={schedule.id}
                        icon="calendar"
                        title={schedule.course}
                        subtitle={[
                          `${dayLabel(schedule.dayOfWeek)} · ${schedule.startTime}–${schedule.endTime}`,
                          lab?.name ?? schedule.room,
                          schedule.classId,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      />
                    );
                  })
                ) : (
                  <Text style={sheet.note}>Belum ada jadwal mingguan terhubung ke laboratorium.</Text>
                )}
              </>
            )}

            {section === 'history' &&
              (data.activityHistory.length ? (
                data.activityHistory.map((s) => {
                  const lab = s.labId ? labNameMap.get(s.labId) : undefined;
                  return (
                    <SurfaceCard
                      key={s.id}
                      title={s.title}
                      icon="calendar"
                      subtitle={[
                        lab?.name,
                        s.classId,
                        s.date,
                        `${s.startTime}–${s.endTime}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      pillLabel="■ Selesai"
                      pillTone="neutral"
                    />
                  );
                })
              ) : (
                <Text style={sheet.note}>Tidak ada riwayat sesi selesai pada periode ini.</Text>
              ))}

            {section === 'labs' &&
              (data.laboratories.length ? (
                data.laboratories.map(
                  ({ laboratory: l, status, totalPraktikan, berlangsung, berikutnya, schedules }) => {
                    const pill = labStatusPill(status);
                    return (
                      <SurfaceCard
                        key={l.id}
                        title={l.name}
                        icon="lab"
                        subtitle={[
                          l.mataKuliah,
                          `${totalPraktikan ?? '—'} praktikan`,
                          formatLabLocation(l.latitude, l.longitude, l.radiusMeters),
                          `${schedules.length} jadwal`,
                          berlangsung.length
                            ? `${berlangsung.length} sesi berlangsung`
                            : berikutnya
                              ? `Berikutnya: ${berikutnya.date} ${berikutnya.startTime}`
                              : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        pillLabel={pill.label}
                        pillTone={pill.tone}
                        onPress={() =>
                          router.push({ pathname: '/maps', params: { labId: l.id } } as Href)
                        }
                      />
                    );
                  },
                )
              ) : (
                <Text style={sheet.note}>Belum ada laboratorium dalam penugasan.</Text>
              ))}

            {section === 'fines' &&
              (data.fines ? (
                <>
                  <Metrics
                    items={[
                      ['Tagihan', data.fines.totalCount],
                      ['Dibayar', money(data.fines.paidAmount)],
                      ['Menunggu', money(data.fines.pendingAmount)],
                    ]}
                  />
                  <SurfaceCard
                    icon="wallet"
                    title={`Total tagihan: ${money(data.fines.totalAmount)}`}
                    subtitle={`Dibayar ${money(data.fines.paidAmount)} · Menunggu ${money(data.fines.pendingAmount)}`}
                  />
                  <Text style={sheet.note}>
                    Hanya menampilkan agregat harian laboratorium penugasan (`fineDaily`), tanpa data
                    pembayaran pribadi praktikan.
                  </Text>
                </>
              ) : (
                <Text style={sheet.note}>Data agregasi denda belum tersedia.</Text>
              ))}
          </>
        )
      )}
    </RoleScreen>
  );
}
