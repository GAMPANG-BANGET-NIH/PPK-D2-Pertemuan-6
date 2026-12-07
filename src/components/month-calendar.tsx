import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { UI, sheet } from './presensi-ui';

export function campusDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
export function longDate(date: string, year = false) {
  const day = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(day.getTime()) ? date : day.toLocaleDateString('id-ID', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', ...(year && { year: 'numeric' }) });
}
export function shiftMonth(month: string, offset: number) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + offset, 1)).toISOString().slice(0, 7);
}

const sessionColors = [UI.accent, UI.primary, UI.sky];
const weekdays = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export function MonthCalendar({ month, dates, sessionCounts, dots, selected, onChangeMonth, onDay }: {
  month: string;
  dates: ReadonlySet<string>;
  sessionCounts?: ReadonlyMap<string, number>;
  dots?: ReadonlyMap<string, readonly string[]>;
  selected?: string;
  onChangeMonth: (month: string) => void;
  onDay: (date: string) => void;
}) {
  const [year, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(year, m - 1, 1));
  const leading = (first.getUTCDay() + 6) % 7;
  const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const monthName = first.toLocaleDateString('id-ID', { year: 'numeric', month: 'long', timeZone: 'UTC' });
  const today = campusDate();
  return <View style={[sheet.panel, s.calendar]}>
    <View style={s.head}>
      <Text style={s.monthName}>{monthName}</Text>
      <View style={s.arrows}>
        {([-1, 1] as const).map(offset => (
          <Pressable
            key={offset}
            accessibilityRole="button"
            accessibilityLabel={offset < 0 ? 'Bulan sebelumnya' : 'Bulan berikutnya'}
            hitSlop={6}
            style={({ pressed }) => [s.arrow, pressed && { opacity: 0.7 }]}
            onPress={() => onChangeMonth(shiftMonth(month, offset))}
          >
            <Text style={s.arrowText}>{offset < 0 ? '‹' : '›'}</Text>
          </Pressable>
        ))}
      </View>
    </View>
    <View style={s.week}>{weekdays.map(day => <Text key={day} style={s.weekday}>{day}</Text>)}</View>
    {Array.from({ length: Math.ceil((leading + last) / 7) }, (_, row) => <View key={row} style={s.week}>
      {Array.from({ length: 7 }, (_, col) => {
        const day = row * 7 + col - leading + 1;
        if (day < 1 || day > last) return <View key={col} style={s.cell} />;
        const date = `${month}-${String(day).padStart(2, '0')}`;
        const marked = dates.has(date);
        const active = selected === date;
        const isToday = date === today;
        const count = sessionCounts?.get(date) ?? 0;
        const dotColors = dots?.get(date) ?? [];
        const hasDots = dotColors.length > 0;
        const label = longDate(date, true) + (sessionCounts ? `, ${count ? `${count} sesi praktikum` : 'tidak ada sesi praktikum'}` : '');
        const disabled = !marked && !sessionCounts && !hasDots;
        return <Pressable
          key={col}
          disabled={disabled}
          accessibilityRole={disabled ? 'text' : 'button'}
          accessibilityLabel={label}
          {...(sessionCounts && Platform.OS === 'web' ? { 'aria-pressed': active } : {})}
          accessibilityState={{ selected: active, disabled }}
          style={s.cell}
          onPress={() => onDay(date)}
        >
          <View style={[s.dot, isToday && !active && s.todayDot, active && s.activeDot]}>
            <Text style={[
              s.dayText,
              (marked || active) && s.dayTextStrong,
              isToday && !active && s.todayText,
              active && s.dayTextActive,
              disabled && s.dayTextDisabled,
            ]}>{day}</Text>
          </View>
          {sessionCounts ? (
            <View aria-hidden style={s.markers}>
              {sessionColors.slice(0, count).map(color => <View key={color} style={[s.bullet, { backgroundColor: color }]} />)}
              {count > sessionColors.length && <Text allowFontScaling={false} style={s.overflow}>…</Text>}
            </View>
          ) : hasDots ? (
            <View aria-hidden style={s.markers}>
              {dotColors.slice(0, 3).map((color, index) => <View key={`${color}-${index}`} style={[s.bullet, { backgroundColor: color }]} />)}
            </View>
          ) : marked ? (
            <View aria-hidden style={s.markers}><View style={[s.bullet, { backgroundColor: UI.sky }]} /></View>
          ) : null}
        </Pressable>;
      })}
    </View>)}
  </View>;
}

const s = StyleSheet.create({
  calendar: { paddingVertical: 10, paddingHorizontal: 6, gap: 0 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, marginBottom: 6 },
  monthName: { flex: 1, fontSize: 16, fontWeight: '700', color: UI.ink },
  arrows: { flexDirection: 'row', gap: 8 },
  arrow: { width: 36, height: 36, borderRadius: 999, backgroundColor: UI.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontSize: 20, lineHeight: 22, color: UI.primary, fontWeight: '700' },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 11, color: UI.inkMuted, fontWeight: '600', paddingVertical: 4 },
  cell: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'flex-start', paddingVertical: 3, gap: 2 },
  dot: { minWidth: 28, minHeight: 28, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  todayDot: { borderWidth: 1.5, borderColor: UI.primary },
  activeDot: { backgroundColor: UI.primary },
  dayText: { fontSize: 13, color: UI.ink },
  dayTextStrong: { fontWeight: '700' },
  todayText: { color: UI.primary, fontWeight: '700' },
  dayTextActive: { color: UI.surface, fontWeight: '700' },
  dayTextDisabled: { color: UI.inkSubtle },
  markers: { minHeight: 7, flexDirection: 'row', gap: 2, alignItems: 'center' },
  bullet: { width: 5, height: 5, borderRadius: 3 },
  overflow: { fontSize: 10, lineHeight: 12, color: UI.inkMuted },
});
