
import { useEffect, useMemo, useState } from 'react';
import { getErrorMessage } from '../utils/errors';

import type {
    AslabLaboratorium,
    SessionLabInfo,
} from '../services/laboratorium';

export type DashboardFilter =
  | 'hari'
  | 'minggu'
  | 'bulan';

export type DashboardLabItem = {
  laboratory: AslabLaboratorium;
  totalPraktikan: number | null;
  status: 'aktif' | 'nonaktif' | 'berlangsung';
  berlangsung: SessionLabInfo[];
  berikutnya: SessionLabInfo | null;
};

export type DashboardFineSummary = {
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
  totalCount: number;
};

export type DashboardStats = {
  totalLaboratories: number;
  activeLaboratories: number;
  inactiveLaboratories: number;
  totalPraktikan: number | null;
  ongoingSessions: number;
  laboratories: DashboardLabItem[];
  activityHistory: SessionLabInfo[];
  fines: DashboardFineSummary | null;
};

export type DashboardInput = {
  laboratories: AslabLaboratorium[];
  sessions: SessionLabInfo[];
  memberUidsByLab: ReadonlyMap<string, readonly string[]>;
  filter: DashboardFilter;
  fines?: DashboardFineSummary | null;
  now?: Date;
};

export const DASHBOARD_FILTERS: {
  value: DashboardFilter;
  label: string;
}[] = [
  { value: 'hari', label: 'Hari Ini' },
  { value: 'minggu', label: 'Minggu Ini' },
  { value: 'bulan', label: 'Bulan Ini' },
];

export function getDashboardDateRange(
  filter: DashboardFilter,
  now: Date = new Date(),
) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = Number(
    parts.find((part) => part.type === 'year')?.value,
  );

  const month = Number(
    parts.find((part) => part.type === 'month')?.value,
  );

  const day = Number(
    parts.find((part) => part.type === 'day')?.value,
  );

  const start = new Date(
    Date.UTC(year, month - 1, day),
  );

  const end = new Date(start.getTime());

  if (filter === 'minggu') {
    const offset = (start.getUTCDay() + 6) % 7;

    start.setUTCDate(start.getUTCDate() - offset);

    end.setTime(start.getTime());
    end.setUTCDate(end.getUTCDate() + 6);
  }

  if (filter === 'bulan') {
    start.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
  }

  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

function compareSessionDate(
  a: SessionLabInfo,
  b: SessionLabInfo,
): number {
  return (
    a.date.localeCompare(b.date) ||
    a.startTime.localeCompare(b.startTime)
  );
}

export function buildDashboardStats(
  input: DashboardInput,
): DashboardStats {
  const {
    laboratories,
    sessions,
    memberUidsByLab,
    filter,
    fines = null,
    now = new Date(),
  } = input;

  const today =
    getDashboardDateRange('hari', now).startDate;

  const { startDate, endDate } =
    getDashboardDateRange(filter, now);

  const labIds = new Set(
    laboratories.map((lab) => lab.id),
  );

  const scopedSessions = sessions.filter(
    (session) =>
      session.labId !== null &&
      labIds.has(session.labId),
  );

  const uniquePraktikan = new Set<string>();

  let allMembersLoaded = true;

  const laboratoryItems: DashboardLabItem[] =
    laboratories.map((laboratory) => {
      const labSessions = scopedSessions.filter(
        (session) =>
          session.labId === laboratory.id,
      );

      const berlangsung = labSessions
        .filter(
          (session) => session.status === 'dibuka',
        )
        .sort(compareSessionDate);

      const berikutnya =
        labSessions
          .filter(
            (session) =>
              session.status === 'belum_dibuka' &&
              session.date >= today,
          )
          .sort(compareSessionDate)[0] ?? null;

      const memberUids =
        memberUidsByLab.get(laboratory.id);

      if (memberUids === undefined) {
        allMembersLoaded = false;
      } else {
        memberUids.forEach((uid) => {
          uniquePraktikan.add(uid);
        });
      }

      const status: DashboardLabItem['status'] =
        berlangsung.length > 0
          ? 'berlangsung'
          : laboratory.active
            ? 'aktif'
            : 'nonaktif';

      return {
        laboratory,
        totalPraktikan:
          memberUids === undefined
            ? null
            : new Set(memberUids).size,
        status,
        berlangsung,
        berikutnya,
      };
    });

  laboratoryItems.sort((a, b) =>
    a.laboratory.name.localeCompare(
      b.laboratory.name,
      'id',
    ),
  );

  const activityHistory = scopedSessions
    .filter(
      (session) =>
        session.status === 'ditutup' &&
        session.date >= startDate &&
        session.date <= endDate,
    )
    .sort((a, b) => compareSessionDate(b, a));

  const activeLaboratories =
    laboratories.filter(
      (lab) => lab.active,
    ).length;

  return {
    totalLaboratories: laboratories.length,

    activeLaboratories,

    inactiveLaboratories:
      laboratories.length - activeLaboratories,

    totalPraktikan: allMembersLoaded
      ? uniquePraktikan.size
      : null,

    ongoingSessions: scopedSessions.filter(
      (session) => session.status === 'dibuka',
    ).length,

    laboratories: laboratoryItems,

    activityHistory,

    fines,
  };
}

export function useDashboardFilter() {
  const [filter, setFilter] =
    useState<DashboardFilter>('hari');

  const dateRange = useMemo(
    () => getDashboardDateRange(filter),
    [filter],
  );

  return {
    filter,
    setFilter,
    dateRange,
    filters: DASHBOARD_FILTERS,
  };
}
export type DashboardSubscription = (
  filter: DashboardFilter,
  onData: (stats: DashboardStats) => void,
  onError: (error: unknown) => void,
) => () => void;

type DashboardQueryState = {
  data: DashboardStats | null;
  loading: boolean;
  error: string | null;
};

function resolveDashboardError(
  error: unknown,
): string {
  if (
    error &&
    typeof error === 'object' &&
    'code' in error
  ) {
    return getErrorMessage(error);
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return getErrorMessage(error);
}

export function useDashboard(
  subscribe: DashboardSubscription | null,
  enabled: boolean,
) {
  const {
    filter,
    setFilter,
    dateRange,
    filters,
  } = useDashboardFilter();

  const [snapshot, setSnapshot] = useState<{
    source: DashboardSubscription;
    filter: DashboardFilter;
    state: DashboardQueryState;
  } | null>(null);

  useEffect(() => {
    if (!enabled || !subscribe) {
      return;
    }

    let active = true;
    let unsubscribe: (() => void) | undefined;

    const publish = (state: DashboardQueryState) => {
      if (!active) return;

      setSnapshot({
        source: subscribe,
        filter,
        state,
      });
    };

    publish({
      data: null,
      loading: true,
      error: null,
    });

    try {
      unsubscribe = subscribe(
        filter,
        (stats) => {
          publish({
            data: stats,
            loading: false,
            error: null,
          });
        },
        (error) => {
          publish({
            data: null,
            loading: false,
            error: resolveDashboardError(error),
          });
        },
      );
    } catch (error) {
      publish({
        data: null,
        loading: false,
        error: resolveDashboardError(error),
      });
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [enabled, subscribe, filter]);

  const ready = enabled && subscribe !== null;

  const state: DashboardQueryState =
    ready &&
    snapshot?.source === subscribe &&
    snapshot.filter === filter
      ? snapshot.state
      : {
          data: null,
          loading: ready,
          error: null,
        };

  return {
    ...state,
    filter,
    setFilter,
    dateRange,
    filters,
    available: ready,
    isEmpty:
      state.data !== null &&
      state.data.totalLaboratories === 0,
  };
}