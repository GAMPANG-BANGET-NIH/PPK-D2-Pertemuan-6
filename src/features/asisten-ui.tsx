/**
 * Komponen UI bersama untuk layar Asprak (Fitur B — Mischa).
 * Hanya dipakai oleh `asisten*.tsx`. Style lokal; tema global tidak diubah.
 */
import { type Href, router } from 'expo-router';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { RoleScreen } from '../components/role-screen';
import { UI } from '../components/presensi-ui';
import type { SessionStatus } from '@/types';

/* ------------------------------------------------------------------ */
/* Konstanta dan helper tampilan                                       */
/* ------------------------------------------------------------------ */

export const STATUS_LABELS: Record<SessionStatus, string> = {
  belum_dibuka: 'Belum dibuka',
  dibuka: 'Dibuka',
  ditutup: 'Ditutup',
};

// Simbol tambahan agar status tidak dibedakan melalui warna saja.
export const STATUS_SYMBOLS: Record<SessionStatus, string> = {
  belum_dibuka: '○',
  dibuka: '●',
  ditutup: '■',
};

export const DAY_NAMES = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
] as const;

export function dayName(dayOfWeek: number): string {
  return DAY_NAMES[dayOfWeek - 1] ?? '-';
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Waktu lokal perangkat: HH.MM */
export function formatClock(date: Date | null): string {
  return date ? `${pad(date.getHours())}.${pad(date.getMinutes())}` : '-';
}

/** "08:00" → "08.00" (konsisten dengan Sprint 1). */
export function formatRange(start: string, end: string): string {
  return `${start.replace(':', '.')}–${end.replace(':', '.')}`;
}

/** Navigasi ke rute string (rute lintas fitur belum tentu ada di tipe saat paralel). */
export function navigate(path: string) {
  router.push(path as Href);
}

export function firstParam(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/* ------------------------------------------------------------------ */
/* Kerangka layar                                                      */
/* ------------------------------------------------------------------ */

export function Screen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <RoleScreen role="asprak" active="sesi" title={title} back>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      {children}
    </RoleScreen>
  );
}

export function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {children}
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

/* ------------------------------------------------------------------ */
/* Tombol, chip, badge                                                 */
/* ------------------------------------------------------------------ */

type ButtonVariant = 'primary' | 'secondary' | 'danger';

export function Button({
  label,
  onPress,
  disabled,
  loading,
  variant = 'primary',
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: ButtonVariant;
  accessibilityLabel?: string;
}) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={[
        styles.button,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'danger' && styles.buttonDanger,
        inactive && styles.buttonDisabled,
      ]}>
      {loading ? (
        <ActivityIndicator color={variant === 'secondary' ? UI.primary : UI.surface} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            variant === 'secondary' && styles.buttonTextSecondary,
            inactive && styles.buttonTextDisabled,
          ]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  disabled,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
        {selected ? '✓ ' : ''}
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={styles.chipRow}>{children}</View>;
}

export function StatusBadge({ status }: { status: SessionStatus }) {
  return (
    <View style={[styles.badge, badgeStyles[status]]}>
      <Text style={styles.badgeText}>
        {STATUS_SYMBOLS[status]} {STATUS_LABELS[status]}
      </Text>
    </View>
  );
}

export function Tag({ text }: { text: string }) {
  return (
    <View style={[styles.badge, styles.tag]}>
      <Text style={styles.badgeText}>{text}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Form                                                                */
/* ------------------------------------------------------------------ */

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  hint,
  keyboardType,
  editable = true,
  maxLength,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  hint?: string;
  keyboardType?: 'default' | 'numbers-and-punctuation';
  editable?: boolean;
  maxLength?: number;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={UI.inkMuted}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType={keyboardType}
        editable={editable}
        maxLength={maxLength}
        style={[styles.input, !editable && styles.inputDisabled]}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <Text accessibilityRole="alert" style={styles.formError}>
      ⚠ {message}
    </Text>
  );
}

export function Notice({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <Text accessibilityLiveRegion="polite" style={styles.notice}>
      {message}
    </Text>
  );
}

/* ------------------------------------------------------------------ */
/* Kondisi loading / error / kosong                                    */
/* ------------------------------------------------------------------ */

export function LoadingBox({ text = 'Memuat data…' }: { text?: string }) {
  return (
    <View style={styles.stateBox} accessibilityLiveRegion="polite">
      <ActivityIndicator color={UI.primary} />
      <Text style={styles.stateText}>{text}</Text>
    </View>
  );
}

export function ErrorBox({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <View style={[styles.stateBox, styles.errorBox]} accessibilityRole="alert">
      <Text style={styles.errorTitle}>Terjadi kesalahan</Text>
      <Text style={styles.stateText}>{message}</Text>
      {onRetry ? <Button label="Coba lagi" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

export function EmptyBox({ text }: { text: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.stateText}>{text}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Modal konfirmasi                                                    */
/* ------------------------------------------------------------------ */

export function ConfirmModal({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Batal',
  busy,
  danger,
  error,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  danger?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!busy) {
          onCancel();
        }
      }}>
      <View style={styles.backdrop}>
        <View style={styles.modalCard} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={styles.modalTitle}>
            {title}
          </Text>
          <Text style={styles.modalMessage}>{message}</Text>
          <FormError message={error ?? null} />
          <View style={styles.modalActions}>
            <View style={styles.modalAction}>
              <Button
                label={cancelLabel}
                variant="secondary"
                disabled={busy}
                onPress={onCancel}
              />
            </View>
            <View style={styles.modalAction}>
              <Button
                label={confirmLabel}
                variant={danger ? 'danger' : 'primary'}
                loading={busy}
                onPress={onConfirm}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Style                                                               */
/* ------------------------------------------------------------------ */

const badgeStyles = StyleSheet.create({
  belum_dibuka: { backgroundColor: UI.skyTint, borderColor: UI.skyBorder },
  dibuka: { backgroundColor: UI.accentTint, borderColor: UI.accentBorder },
  ditutup: { backgroundColor: UI.surfaceMuted, borderColor: UI.borderInput },
});

export const styles = StyleSheet.create({
  subtitle: { fontSize: 14, color: UI.inkMuted },
  section: { gap: 8 },
  sectionTitle: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: UI.ink },
  card: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: UI.surface,
    borderWidth: 1,
    borderColor: UI.border,
    gap: 8,
  },
  cardTitle: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: UI.ink },
  line: { fontSize: 14, lineHeight: 20, color: UI.ink },
  meta: { fontSize: 13, lineHeight: 18, color: UI.inkMuted },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  button: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  buttonPrimary: { backgroundColor: UI.accent },
  buttonSecondary: { backgroundColor: UI.surfaceMuted },
  buttonDanger: { backgroundColor: UI.primary },
  buttonDisabled: { backgroundColor: UI.surfaceMuted, borderColor: 'transparent' },
  buttonText: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: UI.surface, textAlign: 'center' },
  buttonTextSecondary: { color: UI.primary },
  buttonTextDisabled: { color: UI.inkSubtle },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: UI.border,
    backgroundColor: UI.surface,
    justifyContent: 'center',
  },
  chipSelected: { borderColor: UI.softBlueBorder, backgroundColor: UI.softBlue },
  chipText: { fontSize: 14, lineHeight: 18, fontWeight: '600', color: UI.ink },
  chipTextSelected: { color: UI.primary },
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  badgeText: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: UI.ink },
  tag: { backgroundColor: UI.softBlue, borderColor: UI.softBlueBorder },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: UI.ink },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
    color: UI.ink,
    backgroundColor: UI.surface,
    borderColor: UI.borderInput,
  },
  inputDisabled: { backgroundColor: UI.border },
  hint: { fontSize: 12, lineHeight: 16, color: UI.inkMuted },
  formError: {
    fontSize: 13,
    lineHeight: 18,
    color: UI.ink,
    backgroundColor: UI.accentTint,
    borderWidth: 1,
    borderColor: UI.accentBorder,
    padding: 12,
    borderRadius: 12,
  },
  notice: {
    fontSize: 13,
    lineHeight: 18,
    color: UI.ink,
    backgroundColor: UI.skyTint,
    borderWidth: 1,
    borderColor: UI.skyBorder,
    padding: 12,
    borderRadius: 12,
  },
  stateBox: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: UI.surface,
    borderWidth: 1,
    borderColor: UI.border,
    alignItems: 'center',
    gap: 8,
  },
  errorBox: { borderColor: UI.accentBorder, backgroundColor: UI.accentTint },
  errorTitle: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: UI.ink },
  stateText: { fontSize: 13, lineHeight: 18, color: UI.inkMuted, textAlign: 'center' },
  empty: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: UI.inkSubtle,
    backgroundColor: UI.surface,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(22,32,83,0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: UI.surface,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  modalTitle: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: UI.ink },
  modalMessage: { fontSize: 14, lineHeight: 20, color: UI.inkMuted },
  modalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modalAction: { flexGrow: 1, flexBasis: 130 },
});
