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
  canvas: '#F6F7FB',
  surface: '#FFFFFF',
  surfaceMuted: '#EDEEF3',
  border: '#EDEEF3',
  borderInput: '#DDE0EE',
  heroTop: '#3D4883',
  heroMid: '#1D2A6F',
  heroBottom: '#162053',
  primary: '#1D2A6F',
  primaryDark: '#162053',
  accent: '#FF4F20',
  accentDark: '#E0461C',
  accentTint: '#FFEDE9',
  accentBorder: '#FFD3C7',
  sky: '#34B7F1',
  skyTint: '#E7F6FD',
  skyBorder: '#C2E9FF',
  yellow: '#F7E1A0',
  yellowTint: '#FCF3D9',
  yellowBorder: '#FBEECB',
  softBlue: '#E7F6FD',
  softBlueBorder: '#C2E9FF',
  ink: '#1D2A6F',
  inkNavy: '#1D2A6F',
  inkMuted: '#6A72A0',
  inkSubtle: '#A5AAC5',
  successBg: '#FFEDE9',
  successFg: '#E0461C',
  warnBg: '#FCF3D9',
  warnFg: '#1D2A6F',
  dangerBg: '#FFEDE9',
  dangerFg: '#E0461C',
  neutralBg: '#EDEEF3',
  neutralFg: '#6A72A0',
  creamBg: '#FCF3D9',
} as const;

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const TONE_MAP: Record<StatusTone, { bg: string; fg: string }> = {
  success: { bg: UI.accent, fg: UI.surface },
  warning: { bg: UI.yellowTint, fg: UI.primary },
  danger: { bg: UI.primary, fg: UI.surface },
  info: { bg: UI.skyTint, fg: UI.primary },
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
  | 'logout'
  | 'clock';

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

  if (kind === 'clock') {
    return (
      <View style={[glyphStyles.box, { width: s, height: s }]}>
        <View
          style={{
            width: s * 0.8,
            height: s * 0.8,
            borderRadius: s * 0.4,
            borderWidth: stroke,
            borderColor: color,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              position: 'absolute',
              top: s * 0.18,
              width: stroke,
              height: s * 0.2,
              borderRadius: 2,
              backgroundColor: color,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: s * 0.36,
              top: s * 0.38,
              width: s * 0.16,
              height: stroke,
              borderRadius: 2,
              backgroundColor: color,
            }}
          />
        </View>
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
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, gradient(UI.heroMid, UI.heroBottom)]} />;
}

export function currentSemester() {
  const now = new Date();
  const odd = now.getMonth() >= 6;
  const year = now.getFullYear() - (odd ? 0 : 1);
  return `Semester ${odd ? 'Ganjil' : 'Genap'}\n${year}/${year + 1}`;
}

export function HomeHeroHeader({
  title = 'Presensi Kampus',
  semester = currentSemester(),
  identityLine,
  userName,
  ctaLabel,
  onPressCta,
  onPressProfile,
  quickActions,
  rounded = true,
}: {
  title?: string;
  semester?: string;
  identityLine?: string;
  userName?: string;
  ctaLabel: string;
  onPressCta: () => void;
  onPressProfile?: () => void;
  quickActions?: ReactNode;
  rounded?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [term, year] = semester.split('\n');
  const initials = (userName ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || '?';
  return (
    <View style={[styles.homeHero, { paddingTop: insets.top + 14 }, rounded && styles.homeHeroRounded]}>
      <HeroBackdrop />
      <Image
        source={require('../../assets/images/semester-rider.png')}
        resizeMode="contain"
        accessible={false}
        accessibilityIgnoresInvertColors
        style={styles.homeHeroStatue}
      />
      <View style={styles.homeHeroTopRow}>
        <View style={styles.homeHeroAvatar} accessibilityElementsHidden>
          <Text style={styles.homeHeroAvatarText}>{initials}</Text>
        </View>
        <View style={styles.homeHeroIdentity}>
          <Text style={styles.homeHeroGreeting} numberOfLines={1}>{userName ?? 'Presensi Kampus'}</Text>
          <Text style={styles.homeHeroRole} numberOfLines={1}>{identityLine ?? 'Presensi Kampus'}</Text>
        </View>
        {onPressProfile ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Buka profil"
            onPress={onPressProfile}
            style={({ pressed }) => [styles.homeHeroProfile, pressed && { opacity: 0.8 }]}
          >
            <NavGlyph kind="user" color={UI.surface} size={20} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexGrow: 1, minHeight: 40 }} />
      <Text accessibilityRole="header" style={styles.homeHeroTitle}>{title}</Text>
      <Text style={styles.homeHeroSemester}>{term}{year ? ` ${year}` : ''}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={ctaLabel}
        onPress={onPressCta}
        style={({ pressed }) => [styles.homeHeroCta, pressed && { opacity: 0.85 }]}
      >
        <Text style={styles.homeHeroCtaText}>{ctaLabel}</Text>
      </Pressable>
      {quickActions ? <View style={styles.homeHeroQuick}>{quickActions}</View> : null}
    </View>
  );
}

export function SubpageHeader({ title, subtitle, onBack, rightActionLabel, onRightAction }: {
  title: string; subtitle?: string; onBack?: () => void;
  rightActionLabel?: string; onRightAction?: () => void;
}) {
  const { top } = useSafeAreaInsets();
  return <View style={{ paddingTop: top, backgroundColor: UI.heroMid }}>
    <View style={[styles.subHeaderWrap, gradient(UI.heroMid, UI.heroBottom)]}>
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
  accent?: boolean;
  badge?: string | number;
  onPress: () => void;
};

export function QuickActionsRow({ items, tone = 'default' }: { items: QuickActionItem[]; tone?: 'default' | 'hero' }) {
  const hero = tone === 'hero';
  return (
    <View style={styles.quickRow}>
      {items.map((item) => {
        const hasBadge = item.badge !== undefined && item.badge !== null && item.badge !== '' && item.badge !== 0;
        const badgeLabel = hasBadge ? String(item.badge) : '';
        return (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={hasBadge ? `${item.label}, ${badgeLabel}` : item.label}
            onPress={item.onPress}
            style={({ pressed }) => [styles.quickItem, pressed && { opacity: 0.82 }]}
          >
            <View style={[styles.quickBadge, hero ? styles.quickBadgeHero : item.accent && styles.quickBadgeAccent]}>
              <NavGlyph
                kind={item.icon}
                color={hero ? UI.surface : item.accent ? UI.accent : UI.primary}
                size={22}
              />
              {hasBadge && (
                <View style={styles.quickBadgeCount}>
                  <Text style={styles.quickBadgeCountText}>{badgeLabel}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.quickLabel, hero && styles.quickLabelHero]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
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
  const iconBg =
    icon === 'check'
      ? UI.accentTint
      : icon === 'pin' || icon === 'lab'
        ? UI.skyTint
        : UI.surfaceMuted;
  const iconColor =
    icon === 'check'
      ? UI.accent
      : icon === 'pin'
        ? UI.sky
        : UI.primary;

  const inner = (
    <View style={[styles.card, style]}>
      {icon ? (
        <View style={[styles.cardIcon, { backgroundColor: iconBg }]}>
          <NavGlyph kind={icon} color={iconColor} size={20} />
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
      {rightSlot ?? (onPress ? <Text aria-hidden style={styles.chevron}>›</Text> : null)}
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
              color={item.active ? UI.accent : UI.inkSubtle}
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

/** Lembar putih membulat yang menumpuk di atas hero (DESIGN.md: sheet 24dp). */
export function WhiteSheet({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.whiteSheet, style]}>{children}</View>;
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <Text accessibilityRole="header" style={styles.sectionHeaderTitle}>{title}</Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={10}>
          <Text style={styles.sectionHeaderAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function StatCard({
  label,
  value,
  icon,
  tone = 'navy',
  caption,
}: {
  label: string;
  value: string | number;
  icon: IconKind;
  tone?: 'orange' | 'yellow' | 'navy';
  caption?: string;
}) {
  const background =
    tone === 'orange'
      ? gradient(UI.accent, UI.accentDark)
      : tone === 'navy'
        ? gradient(UI.primary, UI.primaryDark)
        : { backgroundColor: UI.yellowTint, borderWidth: 1, borderColor: UI.yellowBorder };
  const foreground = tone === 'yellow' ? UI.primary : UI.surface;
  return (
    <View style={[styles.statCard, background]}>
      <NavGlyph kind={icon} color={foreground} size={18} />
      <Text style={[styles.statValue, { color: foreground }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={[styles.statLabel, { color: foreground, opacity: tone === 'yellow' ? 0.78 : 0.94 }]} numberOfLines={1}>{label}</Text>
      {caption ? <Text style={[styles.statCaption, { color: foreground }]} numberOfLines={1}>{caption}</Text> : null}
    </View>
  );
}

/**
 * Donut chart murni React Native (tanpa dependency baru): ring disusun dari
 * potongan kecil yang diputar mengelilingi titik pusat.
 */
export function DonutChart({
  segments,
  size = 124,
  thickness = 16,
  centerLabel,
  centerCaption,
  trackColor = UI.surfaceMuted,
}: {
  segments: readonly { value: number; color: string }[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerCaption?: string;
  trackColor?: string;
}) {
  const ticks = 72;
  const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0);
  const tickWidth = Math.max(3, (Math.PI * (size - thickness)) / ticks + 1.4);
  const colorAt = (index: number) => {
    if (total <= 0) return trackColor;
    let cursor = (index / ticks) * total;
    for (const segment of segments) {
      const value = Math.max(0, segment.value);
      if (cursor < value) return segment.color;
      cursor -= value;
    }
    return segments.length ? segments[segments.length - 1].color : trackColor;
  };
  return (
    <View style={{ width: size, height: size }}>
      {Array.from({ length: ticks }, (_, index) => (
        <View
          key={index}
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: size,
            height: size,
            alignItems: 'center',
            transform: [{ rotate: `${(index * 360) / ticks}deg` }],
          }}
        >
          <View style={{ width: tickWidth, height: thickness, backgroundColor: colorAt(index) }} />
        </View>
      ))}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: thickness,
          top: thickness,
          width: size - thickness * 2,
          height: size - thickness * 2,
          borderRadius: (size - thickness * 2) / 2,
          backgroundColor: UI.surface,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 1,
        }}
      >
        {centerLabel ? <Text style={styles.donutValue}>{centerLabel}</Text> : null}
        {centerCaption ? <Text style={styles.donutCaption}>{centerCaption}</Text> : null}
      </View>
    </View>
  );
}

export function AttendanceLegend({ items }: { items: readonly { label: string; color: string }[] }) {
  return (
    <View style={styles.legend}>
      {items.map((item) => (
        <View key={item.label} style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: item.color }]} />
          <Text style={styles.legendLabel}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Kartu sesi bergaya timeline: kolom waktu di kiri, kartu beraksen di kanan. */
export function SessionTimelineCard({
  startTime,
  endTime,
  duration,
  title,
  subtitle,
  statusLabel,
  statusTone = 'neutral',
  accent = UI.accent,
  children,
}: {
  startTime: string;
  endTime: string;
  duration?: string;
  title: string;
  subtitle?: string;
  statusLabel?: string;
  statusTone?: StatusTone;
  accent?: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.timelineRow}>
      <View style={styles.timelineTime}>
        <Text style={styles.timelineStart}>{startTime}</Text>
        <Text style={styles.timelineEnd}>{endTime}</Text>
        {duration ? (
          <View style={styles.timelineDuration}>
            <Text style={styles.timelineDurationText}>{duration}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.timelineCard}>
        <View style={[styles.timelineAccent, { backgroundColor: accent }]} />
        <View style={styles.timelineBody}>
          <View style={styles.timelineTitleRow}>
            <Text style={styles.timelineTitle} numberOfLines={2}>{title}</Text>
            {statusLabel ? <StatusPill label={statusLabel} tone={statusTone} /> : null}
          </View>
          {subtitle ? <Text style={styles.timelineSubtitle}>{subtitle}</Text> : null}
          {children}
        </View>
      </View>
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
  homeHero: { minHeight: 292, paddingHorizontal: 16, paddingBottom: 40, backgroundColor: UI.heroMid, overflow: 'hidden' },
  homeHeroRounded: { borderRadius: 22 },
  homeHeroStatue: { position: 'absolute', right: -18, bottom: 30, width: '63%', height: '80%', opacity: 0.55 },
  homeHeroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  homeHeroAvatar: {
    width: 42, height: 42, borderRadius: 999, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.85)',
    backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center',
  },
  homeHeroAvatarText: { color: UI.surface, fontSize: 14, fontWeight: '700' },
  homeHeroIdentity: { flex: 1, minWidth: 0, gap: 2 },
  homeHeroGreeting: { color: UI.surface, fontSize: 15, fontWeight: '700' },
  homeHeroRole: { color: 'rgba(255,255,255,0.72)', fontSize: 12 },
  homeHeroProfile: {
    width: 44, height: 44, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', alignItems: 'center', justifyContent: 'center',
  },
  homeHeroTitle: { color: UI.surface, fontSize: 27, fontWeight: '700', lineHeight: 34 },
  homeHeroSemester: { color: 'rgba(255,255,255,0.82)', fontSize: 15, fontWeight: '600', lineHeight: 21 },
  homeHeroCta: {
    alignSelf: 'flex-start', minHeight: 46, marginTop: 12, paddingHorizontal: 24, borderRadius: 999,
    backgroundColor: UI.accent, justifyContent: 'center', alignItems: 'center',
  },
  homeHeroCtaText: { color: UI.surface, fontSize: 14, fontWeight: '700' },
  homeHeroQuick: { marginTop: 22 },
  subHeaderWrap: { minHeight: 53, justifyContent: 'center', paddingHorizontal: 50, paddingVertical: 10 },
  subTitle: { color: UI.surface, fontSize: 18, lineHeight: 24, fontWeight: '600', textAlign: 'center' },
  subSubtitle: { color: UI.inkMuted, backgroundColor: UI.canvas, paddingHorizontal: 16, paddingTop: 10 },
  backBtn: { position: 'absolute', left: 4, width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  backArrow: { width: 12, height: 12, borderLeftWidth: 2.5, borderBottomWidth: 2.5, borderColor: UI.surface, transform: [{ rotate: '45deg' }] },
  rightBtn: { position: 'absolute', right: 8, minHeight: 44, justifyContent: 'center' },
  actionText: { color: UI.surface, fontWeight: '600' },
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
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: UI.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickBadgeAccent: {
    backgroundColor: UI.accentTint,
  },
  quickBadgeHero: {
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  quickLabelHero: {
    color: 'rgba(255,255,255,0.92)',
  },
  quickBadgeCount: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 20,
    height: 20,
    borderRadius: 999,
    paddingHorizontal: 5,
    backgroundColor: UI.accent,
    borderWidth: 2,
    borderColor: UI.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickBadgeCountText: {
    color: UI.surface,
    fontSize: 10,
    fontWeight: '700',
  },
  quickLabel: {
    color: UI.inkMuted,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  card: {
    backgroundColor: UI.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: UI.border,
    padding: 14,
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: UI.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 3,
  },
  cardTitle: {
    color: UI.ink,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  cardSubtitle: {
    color: UI.inkMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  chevron: {
    color: UI.inkSubtle,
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
    backgroundColor: UI.accentTint,
  },
  bottomLabel: {
    fontSize: 11,
  },
  bottomLabelActive: {
    color: UI.accent,
    fontWeight: '700',
  },
  bottomLabelInactive: {
    color: UI.inkSubtle,
    fontWeight: '500',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(22, 32, 83, 0.52)',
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
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 24,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: UI.borderInput,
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
    backgroundColor: UI.surfaceMuted,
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
    backgroundColor: UI.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  modalConfirmText: {
    color: UI.surface,
    fontSize: 14,
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.55,
  },
  whiteSheet: {
    backgroundColor: UI.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: -26,
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 8,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 4,
  },
  sectionHeaderTitle: {
    color: UI.ink,
    fontSize: 16,
    fontWeight: '700',
  },
  sectionHeaderAction: {
    color: UI.accent,
    fontSize: 12,
    fontWeight: '700',
  },
  statCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    gap: 4,
    minHeight: 104,
    justifyContent: 'center',
  },
  statValue: {
    fontSize: 28,
    fontWeight: '700',
    lineHeight: 34,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  statCaption: {
    fontSize: 10,
    fontWeight: '500',
    opacity: 0.75,
  },
  donutValue: {
    color: UI.ink,
    fontSize: 24,
    fontWeight: '700',
  },
  donutCaption: {
    color: UI.inkMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLabel: {
    color: UI.inkMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  timelineRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'stretch',
  },
  timelineTime: {
    width: 58,
    paddingTop: 12,
    alignItems: 'flex-start',
    gap: 1,
  },
  timelineStart: {
    color: UI.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  timelineEnd: {
    color: UI.inkMuted,
    fontSize: 11,
  },
  timelineDuration: {
    marginTop: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: UI.surfaceMuted,
  },
  timelineDurationText: {
    color: UI.inkMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  timelineCard: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    backgroundColor: UI.surface,
    borderWidth: 1,
    borderColor: UI.border,
    borderRadius: 12,
    overflow: 'hidden',
  },
  timelineAccent: {
    width: 4,
  },
  timelineBody: {
    flex: 1,
    minWidth: 0,
    padding: 12,
    gap: 6,
  },
  timelineTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  timelineTitle: {
    flexShrink: 1,
    color: UI.ink,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  timelineSubtitle: {
    color: UI.inkMuted,
    fontSize: 12,
    lineHeight: 17,
  },
});
export function Action({ title, onPress, secondary, disabled = false, busy = false }: {
  title: string; onPress: () => void; secondary?: boolean; disabled?: boolean; busy?: boolean;
}) {
  const inactive = disabled || busy;
  return <Pressable accessibilityRole="button" accessibilityLabel={title}
    accessibilityState={{ disabled: inactive, busy }} disabled={inactive} onPress={onPress}
    style={({ pressed }) => [
      sheet.action,
      secondary && { backgroundColor: UI.surfaceMuted },
      inactive && !secondary && { backgroundColor: UI.surfaceMuted },
      pressed && !inactive && { backgroundColor: secondary ? UI.borderInput : UI.accentDark },
      inactive && secondary && { opacity: 0.55 },
    ]}>
    {busy && <ActivityIndicator color={secondary || inactive ? UI.primary : UI.surface} />}
    <Text style={{ fontSize: 15, fontWeight: '700', textAlign: 'center', color: inactive && !secondary ? UI.inkSubtle : secondary ? UI.primary : UI.surface }}>{title}</Text>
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
    style={[sheet.chip, item.key === value && { backgroundColor: UI.skyTint, borderWidth: 1, borderColor: UI.skyBorder }]}>
    <Text style={{ fontSize: 13, fontWeight: value === item.key ? '700' : '600', color: value === item.key ? UI.primary : UI.inkMuted }}>{item.label}</Text>
  </Pressable>)}</View>;
}

export function Metrics({ items }: { items: readonly [string, string | number][] }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{items.map(([label, value]) => {
    const amount = typeof value === 'string' && value.startsWith('Rp');
    return <View key={label} style={[sheet.panel, { flexGrow: 1, flexBasis: 0, minWidth: amount ? 20 + value.length * 11 : 80, maxWidth: '100%', paddingHorizontal: 10, backgroundColor: UI.skyTint, borderColor: UI.skyBorder }]}>
      <Text style={[sheet.count, { color: UI.primary }, amount && { fontSize: 18 }]}>{value}</Text>
      <Text style={sheet.note}>{label}</Text>
    </View>;
  })}</View>;
}

export const sheet = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.canvas },
  content: { width: '100%', alignSelf: 'center', maxWidth: 720, padding: 16, gap: 12, paddingBottom: 24 },
  panel: { padding: 14, gap: 6, borderWidth: 1, borderColor: UI.border, backgroundColor: UI.surface, borderRadius: 16 },
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, gap: 12 },
  label: { fontSize: 14, color: UI.inkMuted }, value: { flexShrink: 1, fontSize: 15, fontWeight: '700', textAlign: 'right', color: UI.ink },
  heading: { fontSize: 16, fontWeight: '700', color: UI.ink }, note: { color: UI.inkMuted, fontSize: 13, lineHeight: 19 },
  alert: { color: UI.dangerFg, fontSize: 14, fontWeight: '600', paddingVertical: 4 }, count: { fontSize: 22, color: UI.ink, fontWeight: '700' },
  action: { backgroundColor: UI.accent, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, minHeight: 48, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 14, minHeight: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: UI.surfaceMuted },
  input: { backgroundColor: UI.surface, color: UI.ink, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: UI.borderInput, minHeight: 46 },
});
