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
  const [y,m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + offset, 1)).toISOString().slice(0,7);
}
const sessionColors = [UI.primary, UI.successFg, UI.warnFg];

export function MonthCalendar({ month, dates, sessionCounts, selected, onChangeMonth, onDay }: {
  month: string; dates: ReadonlySet<string>; sessionCounts?: ReadonlyMap<string, number>; selected?: string;
  onChangeMonth: (month: string) => void; onDay: (date: string) => void;
}) {
  const [year, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(year, m - 1, 1));
  const leading = (first.getUTCDay() + 6) % 7;
  const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const monthName = first.toLocaleDateString('id-ID', { year:'numeric', month:'long', timeZone:'UTC' });
  return <View style={[sheet.panel, s.calendar]}>
    <View style={s.head}><Text style={[sheet.heading, {flex:1}]}>{monthName}</Text>
      {([-1,1] as const).map(offset => <Pressable key={offset} accessibilityRole="button" accessibilityLabel={offset < 0 ? 'Bulan sebelumnya' : 'Bulan berikutnya'} style={s.arrow} onPress={() => onChangeMonth(shiftMonth(month,offset))}><Text style={s.arrowText}>{offset < 0 ? '‹' : '›'}</Text></Pressable>)}
    </View>
    <View style={s.week}>{['Sn','Sl','Rb','Km','Jm','Sb','Mg'].map(day => <Text key={day} style={s.weekday}>{day}</Text>)}</View>
    {Array.from({length:Math.ceil((leading+last)/7)}, (_,row) => <View key={row} style={s.week}>{Array.from({length:7},(_,col) => {
      const day = row*7+col-leading+1;
      if (day < 1 || day > last) return <View key={col} style={s.cell} />;
      const date = `${month}-${String(day).padStart(2,'0')}`;
      const marked = dates.has(date), active = selected === date;
      const count = sessionCounts?.get(date) ?? 0;
      const label = longDate(date,true) + (sessionCounts ? `, ${count ? `${count} sesi praktikum` : 'tidak ada sesi praktikum'}` : '');
      const disabled = !marked && !sessionCounts;
      return <Pressable key={col} disabled={disabled} accessibilityRole={disabled ? 'text' : 'button'} accessibilityLabel={label}
        {...(sessionCounts && Platform.OS === 'web' ? { 'aria-pressed': active } : {})}
        accessibilityState={{selected: active, disabled}} style={[s.cell, sessionCounts && s.sessionCell]} onPress={() => onDay(date)}>
        <View style={[s.dot,!sessionCounts && marked && {backgroundColor:UI.softBlue},active && {backgroundColor:UI.primary}]}><Text style={{fontSize:14,fontWeight:marked || active?'700':'400',color:active?'white':UI.ink}}>{day}</Text></View>
        {sessionCounts && <View aria-hidden style={s.markers}>
          {sessionColors.slice(0, count).map(color => <View key={color} style={[s.bullet, {backgroundColor:color}]} />)}
          {count > sessionColors.length && <Text allowFontScaling={false} style={s.overflow}>…</Text>}
        </View>}
      </Pressable>;
    })}</View>)}
  </View>;
}
const s = StyleSheet.create({
  calendar: { paddingVertical: 7, gap: 0 },
  head: { flexDirection: 'row', alignItems: 'center' },
  arrow: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontSize: 23, color: UI.primary },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, minHeight: 19, textAlign: 'center', fontSize: 12, color: UI.inkMuted, fontWeight: '600' },
  cell: { flex: 1, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  dot: { minWidth: 27, minHeight: 27, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sessionCell: { minHeight: 44 },
  markers: { minHeight: 14, flexDirection: 'row', gap: 2, alignItems: 'center' },
  bullet: { width: 5, height: 5, borderRadius: 3 },
  overflow: { fontSize: 12, lineHeight: 14, color: UI.inkMuted },
});
