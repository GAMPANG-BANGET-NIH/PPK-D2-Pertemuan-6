import { StyleSheet, Text, View } from 'react-native';
import { UI } from './presensi-ui';

type Point = { latitude: number; longitude: number };
const R = 64;

/** Offline web alternative to native tiles. Geometry is illustrative, never an attendance check. */
export function LabRadiusDiagram({ lab, position, distance }: {
  lab: Point & { name: string; radiusMeters: number }; position: Point | null; distance?: number;
}) {
  const valid = (p: Point) => Number.isFinite(p.latitude) && Math.abs(p.latitude) <= 90 && Number.isFinite(p.longitude) && Math.abs(p.longitude) <= 180;
  if (!valid(lab) || !Number.isFinite(lab.radiusMeters) || lab.radiusMeters <= 0) return null;
  const length = position && valid(position) && typeof distance === 'number' && Number.isFinite(distance) && distance >= 0
    ? R * distance / lab.radiusMeters : null;
  const east = position ? (((position.longitude - lab.longitude + 540) % 360) - 180) * Math.cos(lab.latitude * Math.PI / 180) : 0;
  const north = position ? position.latitude - lab.latitude : 0;
  const unit = Math.hypot(east, north) || 1;
  const x = (length ?? 0) * east / unit, y = -(length ?? 0) * north / unit;
  const visible = length !== null && Math.max(Math.abs(x), Math.abs(y)) <= R + 12;
  return <View accessible accessibilityRole="image" accessibilityLabel={`Skema ${lab.name}, radius ${lab.radiusMeters} meter. ${length === null ? 'Posisi perangkat belum tersedia.' : `Jarak perangkat ${Math.round(distance!)} meter.`}`} style={s.frame}>
    <Text style={s.caption}>Grid lokasi · utara di atas</Text>
    <View style={s.horizontal} /><View style={s.vertical} />
    <View style={s.circle}><View style={s.pin} />{visible && <View style={[s.device, { transform: [{ translateX: x }, { translateY: y }] }]} />}</View>
    <Text style={s.key}>{length === null ? 'Lab · posisi perangkat belum tersedia' : visible ? 'Lab di tengah · titik biru: perangkat' : 'Posisi perangkat di luar bidang gambar'}</Text>
  </View>;
}

const s = StyleSheet.create({
  frame: { height: 212, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: UI.border, backgroundColor: UI.canvas, alignItems: 'center', justifyContent: 'center' },
  circle: { width: R*2, height: R*2, borderRadius: R, borderWidth: 2, borderColor: UI.accent, backgroundColor: 'rgba(255, 79, 32, 0.14)', alignItems: 'center', justifyContent: 'center' },
  pin: { width: 13, height: 13, borderWidth: 3, borderColor: UI.surface, backgroundColor: UI.primary, borderRadius: 3 },
  device: { position: 'absolute', width: 13, height: 13, borderRadius: 7, borderWidth: 2, borderColor: UI.surface, backgroundColor: UI.sky },
  horizontal: { position: 'absolute', width: '100%', height: 1, backgroundColor: UI.borderInput },
  vertical: { position: 'absolute', height: '100%', width: 1, backgroundColor: UI.borderInput },
  caption: { position: 'absolute', top: 9, left: 12, fontSize: 12, color: UI.inkMuted },
  key: { position: 'absolute', bottom: 8, fontSize: 12, color: UI.inkMuted },
});
