
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import { UserHeader } from '../components/user-header';
import { useAuth } from '../context/auth-context';
import { useNetwork } from '../hooks/use-network';

import {
    useDashboard,
    type DashboardSubscription,
} from '../hooks/use-dashboard';

type DashboardProps = {
  subscribe?: DashboardSubscription | null;
};

function formatAmount(value: number): string {
  return `Rp ${value.toLocaleString('id-ID')}`;
}

function StatCard({
  label,
  value,
}: {
  label: string;
  value: number | null;
}) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.description}>{label}</Text>
      <Text style={styles.statValue}>
        {value === null ? '—' : value}
      </Text>
    </View>
  );
}

export default function AslabDashboardScreen({
  subscribe = null,
}: DashboardProps) {
  const { user } = useAuth();
  const { isOnline } = useNetwork();

  const authorized =
    Boolean(user) && String(user?.role) === 'aslab';

  const {
    data: dashboardData,
    loading,
    error,
    filter,
    setFilter,
    filters,
    dateRange,
    available,
    isEmpty,
  } = useDashboard(subscribe, authorized);

  const data = available && !loading && !error ? dashboardData : null;

  if (!authorized) {
    return (
      <SafeAreaView
        style={styles.screen}
        edges={['bottom']}
      >
        {user && <UserHeader />}

        <View style={styles.container}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              Akses Terbatas
            </Text>

            <Text style={styles.description}>
              Dashboard hanya tersedia bagi Aslab.
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['bottom']}
    >
      <UserHeader />

      <ScrollView
        contentContainerStyle={styles.container}
      >
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>
            RUANG KERJA ASLAB
          </Text>

          <Text style={styles.heroTitle}>
            Dashboard Monitoring
          </Text>

          <Text style={styles.heroDescription}>
            Statistik dan aktivitas laboratorium.
          </Text>
        </View>

        {!isOnline && (
          <View style={styles.card}>
            <Text style={styles.errorText}>
              Perangkat sedang offline.
              Data mungkin belum diperbarui.
            </Text>
          </View>
        )}

        <Text style={styles.sectionTitle}>
          Periode Monitoring
        </Text>

        <View style={styles.filterRow}>
          {filters.map((item) => (
            <Pressable
              key={item.value}
              accessibilityRole="button"
              accessibilityState={{
                selected: filter === item.value,
              }}
              onPress={() => setFilter(item.value)}
              style={[
                styles.filterButton,
                filter === item.value &&
                  styles.selectedFilter,
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  filter === item.value &&
                    styles.selectedFilterText,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.description}>
          {dateRange.startDate} — {dateRange.endDate}
        </Text>

        {!available && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              Sumber Data Belum Terhubung
            </Text>

            <Text style={styles.description}>
              Statistik akan tersedia setelah
              integrasi sumber data Aslab.
            </Text>
          </View>
        )}

        {available && loading && (
          <View style={styles.card}>
            <ActivityIndicator color="#1D2A6F" />

            <Text style={styles.description}>
              Memuat data dashboard...
            </Text>
          </View>
        )}

        {available && !loading && error && (
          <View style={styles.card}>
            <Text
              accessibilityRole="alert"
              style={styles.errorText}
            >
              {error}
            </Text>
          </View>
        )}

        {data && isEmpty && (
          <View style={styles.card}>
            <Text style={styles.description}>
              Belum ada laboratorium dalam
              tanggung jawab Anda.
            </Text>
          </View>
        )}

        <Text style={styles.sectionTitle}>
          01 — Ringkasan Statistik
        </Text>

        <View style={styles.statRow}>
          <StatCard
            label="Total Laboratorium"
            value={data?.totalLaboratories ?? null}
          />

          <StatCard
            label="Laboratorium Aktif"
            value={data?.activeLaboratories ?? null}
          />
        </View>

        <View style={styles.statRow}>
          <StatCard
            label="Total Praktikan"
            value={data?.totalPraktikan ?? null}
          />

          <StatCard
            label="Sesi Berlangsung"
            value={data?.ongoingSessions ?? null}
          />
        </View>

        <StatCard
          label="Laboratorium Nonaktif"
          value={data?.inactiveLaboratories ?? null}
        />

        <Text style={styles.sectionTitle}>
          02 — Monitoring Laboratorium
        </Text>

        {data && data.laboratories.length === 0 && (
          <View style={styles.card}>
            <Text style={styles.description}>
              Tidak ada laboratorium.
            </Text>
          </View>
        )}

        {data?.laboratories.map((item) => {
          const lab = item.laboratory;

          return (
            <View
              key={lab.id}
              style={styles.card}
            >
              <Text style={styles.cardTitle}>
                {lab.name}
              </Text>

              <Text style={styles.description}>
                Mata kuliah: {lab.mataKuliah || '—'}
              </Text>

              <Text
                style={[
                  styles.statusText,
                  item.status === 'berlangsung'
                    ? styles.activeText
                    : item.status === 'nonaktif'
                      ? styles.errorText
                      : styles.description,
                ]}
              >
                Status: {item.status}
              </Text>

              <Text style={styles.description}>
                Praktikan: {item.totalPraktikan ?? '—'}
              </Text>

              <Text style={styles.description}>
                Latitude: {lab.latitude ?? '—'}
              </Text>

              <Text style={styles.description}>
                Longitude: {lab.longitude ?? '—'}
              </Text>

              <Text style={styles.description}>
                Radius: {lab.radiusMeters === null
                  ? '—'
                  : `${lab.radiusMeters} meter`}
              </Text>
            </View>
          );
        })}

        <Text style={styles.sectionTitle}>
          03 — Jadwal dan Aktivitas
        </Text>

        {data && data.laboratories.length === 0 && (
          <View style={styles.card}>
            <Text style={styles.description}>
              Tidak ada aktivitas laboratorium.
            </Text>
          </View>
        )}

        {data?.laboratories.map((item) => (
          <View
            key={`activity-${item.laboratory.id}`}
            style={styles.card}
          >
            <Text style={styles.cardTitle}>
              {item.laboratory.name}
            </Text>

            <Text style={styles.fieldLabel}>
              Sesi Berlangsung
            </Text>

            {item.berlangsung.length === 0 ? (
              <Text style={styles.description}>
                Tidak ada sesi berlangsung.
              </Text>
            ) : (
              item.berlangsung.map((session) => (
                <View
                  key={session.id}
                  style={styles.detailBox}
                >
                  <Text style={styles.cardTitle}>
                    {session.title}
                  </Text>

                  <Text style={styles.description}>
                    {session.date}
                  </Text>

                  <Text style={styles.description}>
                    {session.startTime} — {session.endTime}
                  </Text>
                </View>
              ))
            )}

            <Text style={styles.fieldLabel}>
              Sesi Berikutnya
            </Text>

            {item.berikutnya ? (
              <View style={styles.detailBox}>
                <Text style={styles.cardTitle}>
                  {item.berikutnya.title}
                </Text>

                <Text style={styles.description}>
                  {item.berikutnya.date}
                </Text>

                <Text style={styles.description}>
                  {item.berikutnya.startTime}
                  {' — '}
                  {item.berikutnya.endTime}
                </Text>
              </View>
            ) : (
              <Text style={styles.description}>
                Tidak ada sesi berikutnya.
              </Text>
            )}
          </View>
        ))}

        <Text style={styles.sectionTitle}>
          04 — Riwayat Aktivitas
        </Text>

        {data && data.activityHistory.length === 0 && (
          <View style={styles.card}>
            <Text style={styles.description}>
              Tidak ada riwayat pada periode ini.
            </Text>
          </View>
        )}

        {data?.activityHistory.map((session) => (
          <View
            key={`history-${session.id}`}
            style={styles.card}
          >
            <Text style={styles.cardTitle}>
              {session.title}
            </Text>

            <Text style={styles.description}>
              Laboratorium: {
                data.laboratories.find(
                  (item) =>
                    item.laboratory.id === session.labId,
                )?.laboratory.name ?? '—'
              }
            </Text>

            <Text style={styles.description}>
              {session.date}
            </Text>

            <Text style={styles.description}>
              {session.startTime} — {session.endTime}
            </Text>

            <Text style={styles.activeText}>
              Sesi selesai
            </Text>
          </View>
        ))}

        <Text style={styles.sectionTitle}>
          05 — Agregasi Denda
        </Text>

        <View style={styles.card}>
          {data?.fines ? (
            <>
              <Text style={styles.fieldLabel}>
                Total Nominal Denda
              </Text>

              <Text style={styles.statValue}>
                {formatAmount(data.fines.totalAmount)}
              </Text>

              <Text style={styles.description}>
                Dibayar: {
                  formatAmount(data.fines.paidAmount)
                }
              </Text>

              <Text style={styles.description}>
                Menunggu pembayaran: {
                  formatAmount(data.fines.pendingAmount)
                }
              </Text>

              <Text style={styles.description}>
                Jumlah denda: {data.fines.totalCount}
              </Text>
            </>
          ) : (
            <Text style={styles.description}>
              {!available
                ? 'Sumber data agregasi denda belum terhubung.'
                : loading
                  ? 'Memuat data dashboard...'
                  : error
                    ? 'Data agregasi denda tidak dapat ditampilkan.'
                    : 'Data agregasi denda belum tersedia.'}
            </Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F6F7FB',
  },

  container: {
    padding: 16,
    paddingBottom: 44,
    gap: 12,
  },

  hero: {
    backgroundColor: '#1D2A6F',
    borderRadius: 12,
    padding: 18,
    gap: 8,
  },

  eyebrow: {
    color: '#F7E1A0',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },

  heroTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },

  heroDescription: {
    color: '#EDEEF3',
    fontSize: 13,
    lineHeight: 20,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1D2A6F',
    marginTop: 4,
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDE0EE',
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },

  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1D2A6F',
  },

  description: {
    fontSize: 13,
    lineHeight: 19,
    color: '#6A72A0',
  },

  filterRow: {
    flexDirection: 'row',
    gap: 6,
  },

  filterButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#DDE0EE',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },

  selectedFilter: {
    backgroundColor: '#1D2A6F',
    borderColor: '#1D2A6F',
  },

  filterText: {
    color: '#3D4883',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },

  selectedFilterText: {
    color: '#FFFFFF',
  },

  statRow: {
    flexDirection: 'row',
    gap: 8,
  },

  statCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDE0EE',
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },

  statValue: {
    color: '#1D2A6F',
    fontSize: 24,
    fontWeight: '700',
  },

  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#3D4883',
  },

  detailBox: {
    backgroundColor: '#F6F7FB',
    borderWidth: 1,
    borderColor: '#DDE0EE',
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },

  statusText: {
    fontSize: 13,
    fontWeight: '700',
  },

  activeText: {
    color: '#E0461C',
    fontSize: 13,
    fontWeight: '700',
  },

  errorText: {
    color: '#1D2A6F',
    fontSize: 13,
    lineHeight: 19,
  },
});
