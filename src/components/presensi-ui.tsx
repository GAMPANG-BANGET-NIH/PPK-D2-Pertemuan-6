import { type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const HERO_STATUE_IMAGE: ImageSourcePropType = require('../../assets/images/hero-statue.png');

export const UI = {
  canvas: '#F5F7FD',
  surface: '#FFFFFF',
  surfaceMuted: '#F2F5F9',
  border: '#DCE5F3',
  borderInput: '#CBD5E1',
  heroTop: '#2F67BE',
  heroMid: '#1E4D9C',
  heroBottom: '#16386B',
  primary: '#1E53A9',
  primaryDark: '#163C7C',
  softBlue: '#E8F0FD',
  softBlueBorder: '#D2E3FC',
  ink: '#122441',
  inkNavy: '#16295A',
  inkMuted: '#465D7B',
  inkSubtle: '#64748B',
  successBg: '#DCFCE7',
  successFg: '#166534',
  warnBg: '#FEF3C7',
  warnFg: '#92400E',
  dangerBg: '#FEE2E2',
  dangerFg: '#991B1B',
  neutralBg: '#F1F5F9',
  neutralFg: '#334155',
  creamBg: '#FCF9EE',
} as const;

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const TONE_MAP: Record<StatusTone, { bg: string; fg: string }> = {
  success: { bg: UI.successBg, fg: UI.successFg },
  warning: { bg: UI.warnBg, fg: UI.warnFg },
  danger: { bg: UI.dangerBg, fg: UI.dangerFg },
  info: { bg: UI.softBlue, fg: UI.primary },
  neutral: { bg: UI.neutralBg, fg: UI.neutralFg },
};

export type IconKind =
  | 'home'
  | 'calendar'
  | 'check'
  | 'chart'
  | 'user'
  | 'doc'
  | 'wallet'
  | 'lab'
  | 'pin'
  | 'dots'
  | 'logout';

export function NavGlyph({
  kind,
  color = UI.primary,
  size = 20,
}: {
  kind: IconKind;
  color?: string;
  size?: number;
}) {
  const s = size;
  const stroke = Math.max(1.8, Math.round(s * 0.095 * 10) / 10);

  if (kind === 'check') {
    return (
      <View style={[glyphStyles.box, { width: s, height: s }]}>
        <View
          style={{
            width: s * 0.84,
            height: s * 0.84,
            borderRadius: s * 0.42,
            borderWidth: stroke,
            borderColor: color,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: s * 0.36,
              height: s * 0.2,
              borderLeftWidth: stroke,
              borderBottomWidth: stroke,
              borderColor: color,
              transform: [{ rotate: '-45deg' }, { translateY: -s * 0.04 }],
            }}
          />
        </View>
      </View>
    );
  }

  if (kind === 'calendar') {
    return (
      <View style={[glyphStyles.box, { width: s, height: s }]}>
        <View
          style={{
            width: s * 0.78,
            height: s * 0.72,
            borderWidth: stroke,
            borderColor: color,
            borderRadius: s * 0.16,
            justifyContent: 'flex-start',
            overflow: 'hidden',
          }}
        >
          <View style={{ height: stroke, backgroundColor: color, marginTop: s * 0.2 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: s * 0.12 }}>
            <View style={{ width: stroke, height: stroke, backgroundColor: color }} />
            <View style={{ width: stroke, height: stroke, backgroundColor: color }} />
          </View>
        </View>
      </View>
    );
  }

  if (kind === 'doc') {
    return (
      <View style={[glyphStyles.box, { width: s, height: s }]}>
        <View
          style={{
            width: s * 0.68,
            height: s * 0.82,
            borderWidth: stroke,
            borderColor: color,
            borderRadius: s * 0.14,
            paddingHorizontal: s * 0.1,
            justifyContent: 'center',
            gap: s * 0.1,
          }}
        >
          <View style={{ height: stroke, backgroundColor: color, width: '100%' }} />
          <View style={{ height: stroke, backgroundColor: color, width: '75%' }} />
        </View>
      </View>
    );
  }

  if (kind === 'wallet') {
    return (
      <View style={[glyphStyles.box, { width: s, height: s }]}>
        <View
          style={{
            width: s * 0.84,
            height: s * 0.62,
            borderWidth: stroke,
            borderColor: color,
            borderRadius: s * 0.14,
            justifyContent: 'center',
          }}
        >
          <View style={{ height: stroke, backgroundColor: color, marginBottom: s * 0.1 }} />
          <View
            style={{
              alignSelf: 'flex-end',
              marginRight: s * 0.1,
              width: s * 0.16,
              height: s * 0.1,
              borderRadius: 2,
              backgroundColor: color,
            }}
          />
        </View>
      </View>
    );
  }

  if (kind === 'chart') {
    return (
      <View style={[glyphStyles.box, { width: s, height: s, flexDirection: 'row', alignItems: 'flex-end', gap: s * 0.1 }]}>
        <View style={{ width: s * 0.16, height: s * 0.36, backgroundColor: color, borderRadius: 2 }} />
        <View style={{ width: s * 0.16, height: s * 0.72, backgroundColor: color, borderRadius: 2 }} />
        <View style={{ width: s * 0.16, height: s * 0.52, backgroundColor: color, borderRadius: 2 }} />
      </View>
    );
  }

  if (kind === 'lab') {
    return (
      <View style={[glyphStyles.box, { width: s, height: s }]}>
        <View
          style={{
            width: s * 0.3,
            height: s * 0.24,
            borderTopWidth: stroke,
            borderLeftWidth: stroke,
            borderRightWidth: stroke,
            borderColor: color,
          }}
        />
        <View
          style={{
            width: s * 0.74,
            height: s * 0.48,
            borderWidth: stroke,
            borderColor: color,
            borderBottomLeftRadius: s * 0.2,
            borderBottomRightRadius: s * 0.2,
            borderTopLeftRadius: s * 0.08,
            borderTopRightRadius: s * 0.08,
          }}
        />
      </View>
    );
  }

  if (kind === 'pin') {
    return (
      <View style={[glyphStyles.box, { width: s, height: s }]}>
        <View
          style={{
            width: s * 0.58,
            height: s * 0.58,
            borderRadius: s * 0.29,
            borderWidth: stroke,
            borderColor: color,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View style={{ width: s * 0.18, height: s * 0.18, borderRadius: s * 0.09, backgroundColor: color }} />
        </View>
        <View style={{ width: stroke, height: s * 0.18, backgroundColor: color }} />
      </View>
    );
  }

  if (kind === 'user') {
    return (
      <View style={[glyphStyles.box, { width: s, height: s, gap: s * 0.06 }]}>
        <View
          style={{
            width: s * 0.34,
            height: s * 0.34,
            borderRadius: s * 0.17,
            borderWidth: stroke,
            borderColor: color,
          }}
        />
        <View
          style={{
            width: s * 0.68,
            height: s * 0.32,
            borderTopLeftRadius: s * 0.28,
            borderTopRightRadius: s * 0.28,
            borderWidth: stroke,
            borderBottomWidth: 0,
            borderColor: color,
          }}
        />
      </View>
    );
  }

  if (kind === 'dots') {
    return (
      <View style={[glyphStyles.box, { width: s, height: s, flexDirection: 'row', gap: s * 0.1 }]}>
        <View style={{ width: s * 0.16, height: s * 0.16, borderRadius: s * 0.08, backgroundColor: color }} />
        <View style={{ width: s * 0.16, height: s * 0.16, borderRadius: s * 0.08, backgroundColor: color }} />
        <View style={{ width: s * 0.16, height: s * 0.16, borderRadius: s * 0.08, backgroundColor: color }} />
      </View>
    );
  }

  if (kind === 'logout') {
    return (
      <View style={[glyphStyles.box, { width: s, height: s, flexDirection: 'row', gap: s * 0.06 }]}>
        <View
          style={{
            width: s * 0.42,
            height: s * 0.68,
            borderLeftWidth: stroke,
            borderTopWidth: stroke,
            borderBottomWidth: stroke,
            borderColor: color,
            borderTopLeftRadius: 3,
            borderBottomLeftRadius: 3,
          }}
        />
        <View style={{ width: s * 0.28, height: stroke, backgroundColor: color }} />
      </View>
    );
  }

  // home
  return (
    <View style={[glyphStyles.box, { width: s, height: s }]}>
      <View
        style={{
          width: s * 0.56,
          height: s * 0.56,
          borderTopWidth: stroke,
          borderLeftWidth: stroke,
          borderColor: color,
          transform: [{ rotate: '45deg' }, { translateY: s * 0.14 }],
        }}
      />
      <View
        style={{
          width: s * 0.62,
          height: s * 0.42,
          borderLeftWidth: stroke,
          borderRightWidth: stroke,
          borderBottomWidth: stroke,
          borderColor: color,
          marginTop: -s * 0.12,
        }}
      />
    </View>
  );
}

const glyphStyles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});

// Two stops sampled from the supplied board. No extra native dependency.
function gradient(top: string, bottom: string): ViewStyle {
  const value = `linear-gradient(180deg, ${top}, ${bottom})`;
  return { backgroundColor: bottom, ...(Platform.OS === 'web'
    ? { backgroundImage: value } : { experimental_backgroundImage: value }) } as ViewStyle;
}

export function HeroBackdrop() {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, gradient('#426EA8', '#203F72')]} />;
}

function currentSemester() {
  const now = new Date();
  const odd = now.getMonth() >= 6;
  const year = now.getFullYear() - (odd ? 0 : 1);
  return `Semester ${odd ? 'Ganjil' : 'Genap'}\n${year}/${year + 1}`;
}

export function HomeHeroHeader({ semester = currentSemester(), ctaLabel, onPressCta }: {
  title?: string; semester?: string; identityLine?: string; ctaLabel: string;
  onPressCta: () => void; onPressProfile?: () => void;
}) {
  const [term, year] = semester.split('\n');
  return <View style={styles.heroWrap}>
    <HeroBackdrop />
    <Image source={require('../../assets/images/semester-rider.png')} resizeMode="contain"
      accessible={false} accessibilityIgnoresInvertColors style={styles.heroStatue} />
    <View style={styles.heroLeftCol}>
      <Text style={styles.heroSubtitle}>{term}</Text>
      {!!year && <Text style={styles.heroTitle}>{year}</Text>}
      <Pressable accessibilityRole="button" onPress={onPressCta}
        style={({ pressed }) => [styles.heroCta, pressed && { opacity: 0.85 }]}>
        <Text style={styles.heroCtaText}>{ctaLabel}</Text>
      </Pressable>
    </View>
  </View>;
}

export function SubpageHeader({ title, subtitle, onBack, rightActionLabel, onRightAction }: {
  title: string; subtitle?: string; onBack?: () => void;
  rightActionLabel?: string; onRightAction?: () => void;
}) {
  const { top } = useSafeAreaInsets();
  return <View style={{ paddingTop: top, backgroundColor: UI.canvas }}>
    <View style={[styles.subHeaderWrap, gradient('#3867A5', '#2B548F')]}>
      <Text accessibilityRole="header" style={styles.subTitle}>{title}</Text>
      {onBack && <Pressable accessibilityRole="button" accessibilityLabel="Kembali" onPress={onBack} style={styles.backBtn}>
        <View style={styles.backArrow} />
      </Pressable>}
      {rightActionLabel && onRightAction && <Pressable accessibilityRole="button" onPress={onRightAction} style={styles.rightBtn}>
        <Text style={styles.actionText}>{rightActionLabel}</Text>
      </Pressable>}
    </View>
    {!!subtitle && <Text style={styles.subSubtitle}>{subtitle}</Text>}
  </View>;
}

export type QuickActionItem = {
  key: string;
  label: string;
  icon: IconKind;
  onPress: () => void;
};

export function QuickActionsRow({ items }: { items: QuickActionItem[] }) {
  return (
    <View style={styles.quickRow}>
      {items.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="button"
          accessibilityLabel={item.label}
          onPress={item.onPress}
          style={({ pressed }) => [styles.quickItem, pressed && { opacity: 0.82 }]}
        >
          <View style={styles.quickBadge}>
            <NavGlyph kind={item.icon} color={UI.primary} size={22} />
          </View>
          <Text style={styles.quickLabel}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function StatusPill({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: StatusTone;
}) {
  const colors = TONE_MAP[tone];
  return (
    <View style={[styles.pill, { backgroundColor: colors.bg }]}>
      <Text style={[styles.pillText, { color: colors.fg }]}>{label}</Text>
    </View>
  );
}

export function SurfaceCard({
  icon,
  title,
  subtitle,
  pillLabel,
  pillTone,
  onPress,
  rightSlot,
  style,
}: {
  icon?: IconKind;
  title: string;
  subtitle?: string;
  pillLabel?: string;
  pillTone?: StatusTone;
  onPress?: () => void;
  rightSlot?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const inner = (
    <View style={[styles.card, style]}>
      {icon ? (
        <View style={styles.cardIcon}>
          <NavGlyph kind={icon} color={UI.primary} size={20} />
        </View>
      ) : null}
      <View style={styles.cardBody}>
        <Text style={styles.cardTitle}>{title}</Text>
        {subtitle ? <Text style={styles.cardSubtitle}>{subtitle}</Text> : null}
        {pillLabel ? (
          <View style={{ marginTop: 4, alignSelf: 'flex-start' }}>
            <StatusPill label={pillLabel} tone={pillTone} />
          </View>
        ) : null}
      </View>
      {rightSlot}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [pressed && { opacity: 0.85 }]}
      >
        {inner}
      </Pressable>
    );
  }
  return inner;
}

export type BottomNavItem = {
  key: string;
  label: string;
  icon: IconKind;
  active?: boolean;
  onPress: () => void;
};

export function BottomNavBar({ items }: { items: BottomNavItem[] }) {
  const insets = useSafeAreaInsets();
  return (
    <View accessibilityRole="tablist"
      style={[
        styles.bottomBar,
        { paddingBottom: Math.max(insets.bottom, 8) },
      ]}
    >
      {items.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: !!item.active }}
          aria-selected={Boolean(item.active)}
          accessibilityLabel={item.label}
          onPress={item.onPress}
          style={styles.bottomTab}
        >
          <View style={[styles.bottomPill, item.active && styles.bottomPillActive]}>
            <NavGlyph
              kind={item.icon}
              color={item.active ? UI.primary : UI.inkMuted}
              size={22}
            />
          </View>
          <Text
            style={[
              styles.bottomLabel,
              item.active ? styles.bottomLabelActive : styles.bottomLabelInactive,
            ]}
            numberOfLines={1}
          >
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function ConfirmDialogModal({
  visible,
  title,
  description,
  summaryContent,
  confirmLabel,
  cancelLabel = 'Batal',
  busy = false,
  disabled = false,
  variant = 'dialog',
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  description?: string;
  summaryContent?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  variant?: 'dialog' | 'sheet';
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType={variant === 'sheet' ? 'slide' : 'fade'}
      onRequestClose={() => {
        if (!busy) onCancel();
      }}
    >
      <View
        style={[
          styles.modalBackdrop,
          variant === 'sheet' ? styles.modalBackdropSheet : styles.modalBackdropCenter,
        ]}
      >
        <View
          style={[
            styles.modalCard,
            variant === 'sheet' ? styles.modalSheetCard : styles.modalCenterCard,
          ]}
        >
          {variant === 'sheet' ? <View style={styles.sheetHandle} /> : null}
          <Text style={styles.modalTitle} accessibilityRole="header">
            {title}
          </Text>
          {summaryContent}
          {description ? <Text style={styles.modalDesc}>{description}</Text> : null}
          <View style={styles.modalActions}>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={onCancel}
              style={({ pressed }) => [
                styles.modalCancelBtn,
                busy && styles.btnDisabled,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.modalCancelText}>{cancelLabel}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy || disabled}
              onPress={onConfirm}
              style={({ pressed }) => [
                styles.modalConfirmBtn,
                (busy || disabled) && styles.btnDisabled,
                pressed && { opacity: 0.9 },
              ]}
            >
              <Text style={styles.modalConfirmText}>
                {busy ? 'Memproses...' : confirmLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  heroWrap: { minHeight: 148, padding: 16, justifyContent: 'center', borderRadius: 14, overflow: 'hidden' },
  heroStatue: { position: 'absolute', right: '3%', width: '37%', height: '90%', bottom: '5%' },
  heroLeftCol: { maxWidth: '62%', gap: 2 },
  heroTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '700', lineHeight: 34 },
  heroSubtitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  heroCta: { alignSelf: 'flex-start', minHeight: 44, marginTop: 12, paddingHorizontal: 17, justifyContent: 'center', borderRadius: 10, backgroundColor: '#DFEAFC' },
  heroCtaText: { color: UI.primaryDark, fontSize: 14, fontWeight: '700' },
  subHeaderWrap: { minHeight: 53, justifyContent: 'center', paddingHorizontal: 50, paddingVertical: 10 },
  subTitle: { color: 'white', fontSize: 20, lineHeight: 25, fontWeight: '700', textAlign: 'center' },
  subSubtitle: { color: UI.inkMuted, paddingHorizontal: 16, paddingTop: 10 },
  backBtn: { position: 'absolute', left: 4, width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  backArrow: { width: 12, height: 12, borderLeftWidth: 2.5, borderBottomWidth: 2.5, borderColor: '#FFF', transform: [{ rotate: '45deg' }] },
  rightBtn: { position: 'absolute', right: 8, minHeight: 44, justifyContent: 'center' },
  actionText: { color: 'white', fontWeight: '600' },
  quickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  quickItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    minHeight: 84,
    justifyContent: 'center',
  },
  quickBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: UI.softBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    color: UI.ink,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  card: {
    backgroundColor: UI.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: UI.border,
    padding: 12,
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: UI.softBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 3,
  },
  cardTitle: {
    color: UI.ink,
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 21,
  },
  cardSubtitle: {
    color: UI.inkMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  chevron: {
    color: '#94A3B8',
    fontSize: 22,
    fontWeight: '500',
    paddingLeft: 4,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: UI.surface,
    borderTopWidth: 1,
    borderTopColor: UI.border,
    paddingTop: 6,
    paddingHorizontal: 4,
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    gap: 3,
  },
  bottomPill: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 999,
  },
  bottomPillActive: {
    backgroundColor: '#E6EFFC',
  },
  bottomLabel: {
    fontSize: 11,
  },
  bottomLabelActive: {
    color: UI.primary,
    fontWeight: '700',
  },
  bottomLabelInactive: {
    color: UI.inkMuted,
    fontWeight: '500',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
  },
  modalBackdropCenter: {
    justifyContent: 'center',
    padding: 20,
  },
  modalBackdropSheet: {
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: UI.surface,
    padding: 20,
    gap: 14,
  },
  modalCenterCard: {
    borderRadius: 18,
  },
  modalSheetCard: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingBottom: 24,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: UI.inkNavy,
    textAlign: 'center',
  },
  modalDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: UI.inkMuted,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalCancelBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: UI.borderInput,
    backgroundColor: UI.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  modalCancelText: {
    color: UI.inkNavy,
    fontSize: 14,
    fontWeight: '700',
  },
  modalConfirmBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: UI.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  modalConfirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.55,
  },
});
export function Action({ title, onPress, secondary, disabled = false, busy = false }: {
  title: string; onPress: () => void; secondary?: boolean; disabled?: boolean; busy?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title}
    accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={onPress}
    style={({ pressed }) => [sheet.action, secondary && { backgroundColor: UI.softBlue }, (pressed || disabled || busy) && { opacity: 0.55 }]}>
    {busy && <ActivityIndicator color={secondary ? UI.primary : '#FFF'} />}
    <Text style={{ fontSize: 15, fontWeight: '700', textAlign: 'center', color: secondary ? UI.primary : '#FFF' }}>{title}</Text>
  </Pressable>;
}

export function FieldRow({ label, value }: { label: string; value: string }) {
  return <View style={[sheet.panel, sheet.field]}><Text style={sheet.label}>{label}</Text><Text style={sheet.value}>{value}</Text></View>;
}

export function Chips<T extends string>({ items, value, onChange }: {
  items: readonly { key: T; label: string }[]; value: T; onChange: (key: T) => void;
}) {
  return <View style={sheet.chips}>{items.map(item => <Pressable key={item.key} accessibilityRole="button"
    accessibilityState={{ selected: value === item.key }} onPress={() => onChange(item.key)}
    style={[sheet.chip, item.key === value && { backgroundColor: '#E5EDFC' }]}>
    <Text style={{ fontSize: 13, fontWeight: value === item.key ? '700' : '600', color: value === item.key ? UI.primary : UI.inkMuted }}>{item.label}</Text>
  </Pressable>)}</View>;
}

export function Metrics({ items }: { items: readonly [string, string | number][] }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{items.map(([label, value]) => {
    const amount = typeof value === 'string' && value.startsWith('Rp');
    return <View key={label} style={[sheet.panel, { flexGrow: 1, flexBasis: 0, minWidth: amount ? 20 + value.length * 11 : 80, maxWidth: '100%', paddingHorizontal: 10, backgroundColor: '#E2ECFC', borderWidth: 0 }]}>
      <Text style={[sheet.count, { color: UI.primary }, amount && { fontSize: 18 }]}>{value}</Text>
      <Text style={sheet.note}>{label}</Text>
    </View>;
  })}</View>;
}

export const sheet = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.canvas },
  content: { width: '100%', alignSelf: 'center', maxWidth: 720, padding: 15, gap: 10, paddingBottom: 24 },
  panel: { padding: 13, gap: 5, borderWidth: 1, borderColor: UI.border, backgroundColor: UI.surface, borderRadius: 13 },
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, gap: 12 },
  label: { fontSize: 14, color: UI.inkMuted }, value: { flexShrink: 1, fontSize: 15, fontWeight: '700', textAlign: 'right', color: UI.ink },
  heading: { fontSize: 16, fontWeight: '700', color: UI.ink }, note: { color: UI.inkMuted, fontSize: 13, lineHeight: 19 },
  alert: { color: UI.dangerFg, fontSize: 14, paddingVertical: 4 }, count: { fontSize: 22, color: UI.ink, fontWeight: '700' },
  action: { backgroundColor: UI.primary, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 10, minHeight: 46, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 13, minHeight: 42, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E9EEF6' },
  input: { backgroundColor: 'white', color: UI.ink, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: UI.borderInput, minHeight: 44 },
});
