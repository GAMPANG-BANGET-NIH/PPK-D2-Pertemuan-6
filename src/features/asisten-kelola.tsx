/**
 * /kelola — CRUD kelas, jadwal, dan sesi (segmen dalam satu layar).
 * Jadwal dan sesi dibaca per laboratorium penugasan Asprak.
 */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { campusDate, longDate } from '@/components/month-calendar';
import { sheet } from '@/components/presensi-ui';
import { RoleScreen } from '@/components/role-screen';
import { useAuth } from '@/context/auth-context';
import {
  Button,
  Card,
  Chip,
  ChipRow,
  ConfirmModal,
  DAY_NAMES,
  EmptyBox,
  ErrorBox,
  Field,
  FormError,
  LoadingBox,
  Notice,
  Section,
  StatusBadge,
  Tag,
  dayName,
  formatRange,
  styles as ui,
} from '@/features/asisten-ui';
import { errorText, useClasses, useWriteAction } from '@/hooks/use-praktikum';
import type { LabLateConfig } from '@/services/keterlambatan';
import {
  createClass,
  createSchedule,
  createSession,
  deleteClass,
  deleteSchedule,
  deleteSession,
  subscribeSchedules,
  subscribeSessions,
  updateClass,
  updateSchedule,
  updateSession,
  validateClassName,
  validateScheduleInput,
  validateSessionInput,
} from '@/services/praktikum';
import { subscribeAsprakLabScope } from '@/services/sesi';
import type { ClassDoc, Schedule, Session } from '@/types';

type Tab = 'kelas' | 'jadwal' | 'sesi';
type DeleteTarget = { id: string; label: string };
type PanelActions = { write: ReturnType<typeof useWriteAction>; showForm: () => void };

/* ------------------------------------------------------------------ */
/* Layar                                                               */
/* ------------------------------------------------------------------ */

export default function KelolaScreen() {
  const { user } = useAuth();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initialTab = tab === 'sesi' || tab === 'jadwal' ? tab : 'kelas';
  return user?.role === 'asprak'
    ? <AssignedCrud key={user.uid} uid={user.uid} initialTab={initialTab} />
    : <RoleScreen role="asprak" title="Kelola praktikum" back><EmptyBox text="Halaman khusus Asprak." /></RoleScreen>;
}

function AssignedCrud({ uid, initialTab }: { uid: string; initialTab: Tab }) {
  const write = useWriteAction();
  const scroll = useRef<ScrollView>(null);
  const showForm = () => scroll.current?.scrollTo({ y: 0, animated: true });
  const [tab, setTab] = useState<Tab>(initialTab);
  const [labId, setLabId] = useState<string | null>(null);
  const [labs, setLabs] = useState<LabLateConfig[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, retry] = useState(0);
  useEffect(() => subscribeAsprakLabScope(uid, ({ labs, probes }) => {
    if (probes.some((probe) => !probe.subcollectionReadable)) {
      setError('Penugasan laboratorium tidak dapat diperiksa. Hubungi Aslab jika masalah berlanjut.');
      setLabs(null);
      return;
    }
    const assigned = new Set(probes.filter((probe) => probe.isMember).map((probe) => probe.labId));
    setError(null);
    setLabs(labs.filter((lab) => assigned.has(lab.id)));
  }, (failure) => {
    setError(errorText(failure));
    setLabs(null);
  }), [uid, attempt]);

  const lab = labId ? labs?.find((item) => item.id === labId) : labs?.length === 1 ? labs[0] : undefined;

  return (
    <RoleScreen role="asprak" active="sesi" title="Kelola praktikum" back scroll={false}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={sheet.content}>
        <ChipRow>
          <Chip label="Kelas" selected={tab === 'kelas'} disabled={write.busy} onPress={() => setTab('kelas')} />
          <Chip label="Jadwal" selected={tab === 'jadwal'} disabled={write.busy} onPress={() => setTab('jadwal')} />
          <Chip label="Sesi" selected={tab === 'sesi'} disabled={write.busy} onPress={() => setTab('sesi')} />
        </ChipRow>
        {!write.isOnline && <Text accessibilityRole="alert" style={ui.line}>Perangkat offline. Perubahan tidak dapat disimpan.</Text>}
        {error ? <ErrorBox message={error} onRetry={() => { setError(null); retry((n) => n + 1); }} />
          : !labs ? <LoadingBox text="Memuat penugasan laboratorium…" />
          : !labs.length ? <EmptyBox text="Belum ada penugasan laboratorium. Hubungi Aslab." />
          : tab === 'kelas' ? <CrudPanels key="kelas" tab={tab} write={write} showForm={showForm} />
          : <>
            <Text style={ui.fieldLabel}>Laboratorium penugasan</Text>
            <ChipRow>
              {labs.map((item) => <Chip key={item.id} label={item.name} selected={lab?.id === item.id} disabled={write.busy} onPress={() => setLabId(item.id)} />)}
            </ChipRow>
            {lab ? <>
              {!lab.active && <Text style={ui.line}>Laboratorium nonaktif. Hubungi Aslab untuk membuat data baru.</Text>}
              <CrudPanels key={`${tab}:${lab.id}`} tab={tab} lab={lab} write={write} showForm={showForm} />
            </> : <EmptyBox text="Pilih laboratorium untuk melihat jadwal atau sesi." />}
          </>}
      </ScrollView>
    </RoleScreen>
  );
}

function CrudPanels({ tab, lab, ...actions }: PanelActions & { tab: Tab; lab?: LabLateConfig }) {
  const classes = useClasses();
  const [schedules, setSchedules] = useState<Schedule[] | null>(null);
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, retry] = useState(0);
  const labId = lab?.id;
  useEffect(() => {
    if (!labId) return;
    const onError = (failure: unknown) => setError(errorText(failure));
    const stopSchedules = subscribeSchedules(null, setSchedules, onError, labId);
    const stopSessions = tab === 'sesi' ? subscribeSessions(null, setSessions, onError, labId) : null;
    return () => { stopSchedules(); stopSessions?.(); };
  }, [labId, tab, attempt]);

  if (classes.error) return <ErrorBox message={classes.error} onRetry={classes.retry} />;
  if (error) return <ErrorBox message={error} onRetry={() => {
    setSchedules(null);
    setSessions(null);
    setError(null);
    retry((n) => n + 1);
  }} />;
  if (classes.loading) return <LoadingBox />;
  if (tab === 'kelas') return <ClassPanel classes={classes.data} {...actions} />;
  if (!lab || !schedules || (tab === 'sesi' && !sessions)) return <LoadingBox />;
  return tab === 'jadwal'
    ? <SchedulePanel classes={classes.data} schedules={schedules} lab={lab} {...actions} />
    : <SessionPanel classes={classes.data} schedules={schedules} sessions={sessions ?? []} lab={lab} {...actions} />;
}

/* ------------------------------------------------------------------ */
/* Hapus dengan konfirmasi (dipakai tiga panel)                        */
/* ------------------------------------------------------------------ */

function useDeleteFlow(
  { busy, run }: PanelActions['write'],
  noun: string,
  remove: (id: string) => Promise<void>,
  notify: (message: string | null) => void,
  onDone: (id: string) => void,
) {
  const [target, setTarget] = useState<DeleteTarget | null>(null);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    if (!target) {
      return;
    }
    const result = await run(() => remove(target.id));
    if (!result.ok) {
      // Alasan penolakan (mis. masih punya data / presensi) tampil di dialog.
      setError(result.message);
      return;
    }
    onDone(target.id);
    notify(`${noun} "${target.label}" dihapus.`);
    setTarget(null);
    setError(null);
  };

  const modal = (
    <ConfirmModal
      visible={target !== null}
      title={`Hapus ${noun.toLowerCase()}?`}
      message={`${noun} "${target?.label ?? ''}" akan dihapus permanen.`}
      confirmLabel="Ya, hapus"
      danger
      busy={busy}
      error={error}
      onConfirm={confirm}
      onCancel={() => {
        setTarget(null);
        setError(null);
      }}
    />
  );

  return {
    modal,
    ask: (t: DeleteTarget) => {
      notify(null);
      setError(null);
      setTarget(t);
    },
  };
}

/* ------------------------------------------------------------------ */
/* Panel kelas                                                         */
/* ------------------------------------------------------------------ */

function ClassPanel({ classes, write, showForm }: PanelActions & { classes: ClassDoc[] }) {
  const { busy, run, isOnline } = write;
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const del = useDeleteFlow(write, 'Kelas', deleteClass, setNotice, (id) => {
    if (id === editingId) {
      reset();
    }
  });

  function reset() {
    setName('');
    setEditingId(null);
    setError(null);
  }

  const submit = async () => {
    setNotice(null);
    const invalid = validateClassName(name);
    if (invalid) {
      setError(invalid);
      return;
    }
    const lower = name.trim().toLocaleLowerCase('id');
    if (classes.some((c) => c.id !== editingId && c.name.toLocaleLowerCase('id') === lower)) {
      setError(`Kelas dengan nama "${name.trim()}" sudah ada.`);
      return;
    }
    setError(null);
    const result = await run(() =>
      editingId ? updateClass(editingId, name) : createClass(name),
    );
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setNotice(`Kelas "${name.trim()}" ${editingId ? 'diperbarui.' : 'ditambahkan.'}`);
    reset();
  };

  return (
    <>
      <Section title={editingId ? 'Ubah kelas' : 'Tambah kelas'}>
        <Card>
          <Field
            label="Nama kelas"
            value={name}
            onChangeText={setName}
            placeholder="Contoh: SI-5C"
            editable={!busy}
            maxLength={40}
          />
          <FormError message={error} />
          <Button
            label={editingId ? 'Simpan perubahan' : 'Tambah kelas'}
            loading={busy}
            disabled={!isOnline}
            onPress={submit}
          />
          {editingId ? (
            <Button label="Batal ubah" variant="secondary" disabled={busy} onPress={reset} />
          ) : null}
        </Card>
      </Section>

      <Notice message={notice} />

      <Section title={`Daftar kelas (${classes.length})`}>
        {classes.length === 0 ? (
          <EmptyBox text="Belum ada kelas. Tambahkan kelas pertama di atas." />
        ) : (
          classes.map((c) => (
            <Card key={c.id}>
              <Text style={ui.cardTitle}>{c.name}</Text>
              <View style={ui.row}>
                <Button
                  label="Ubah"
                  variant="secondary"
                  accessibilityLabel={`Ubah kelas ${c.name}`}
                  disabled={busy}
                  onPress={() => {
                    setEditingId(c.id);
                    setName(c.name);
                    setError(null);
                    setNotice(null);
                    showForm();
                  }}
                />
                <Button
                  label="Hapus"
                  variant="danger"
                  accessibilityLabel={`Hapus kelas ${c.name}`}
                  disabled={busy || !isOnline}
                  onPress={() => del.ask({ id: c.id, label: c.name })}
                />
              </View>
            </Card>
          ))
        )}
      </Section>
      {del.modal}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Panel jadwal                                                        */
/* ------------------------------------------------------------------ */

function SchedulePanel({
  classes,
  schedules,
  lab,
  write,
  showForm,
}: PanelActions & {
  classes: ClassDoc[];
  schedules: Schedule[];
  lab: LabLateConfig;
}) {
  const { busy, run, isOnline } = write;
  const [classId, setClassId] = useState('');
  const [course, setCourse] = useState('');
  const [day, setDay] = useState(1);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [room, setRoom] = useState(lab.name);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const classNames = useMemo(() => new Map(classes.map((c) => [c.id, c.name])), [classes]);

  function reset() {
    setClassId('');
    setCourse('');
    setDay(1);
    setStart('');
    setEnd('');
    setRoom(lab.name);
    setEditingId(null);
    setError(null);
  }

  const del = useDeleteFlow(write, 'Jadwal', deleteSchedule, setNotice, (id) => {
    if (id === editingId) {
      reset();
    }
  });

  const submit = async () => {
    setNotice(null);
    const input = {
      classId,
      course,
      labId: lab.id,
      dayOfWeek: day,
      startTime: start.trim(),
      endTime: end.trim(),
      room,
    };
    const invalid = validateScheduleInput(input);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (!classNames.has(classId)) {
      setError('Kelas yang dipilih tidak ada.');
      return;
    }
    setError(null);
    const result = await run(() =>
      editingId ? updateSchedule(editingId, input) : createSchedule(input),
    );
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setNotice(`Jadwal "${course.trim()}" di ${lab.name} ${editingId ? 'diperbarui.' : 'ditambahkan.'}`);
    reset();
  };

  return (
    <>
      <Section title={editingId ? 'Ubah jadwal' : 'Tambah jadwal'}>
        <Card>
          <Text style={ui.fieldLabel}>Kelas</Text>
          {classes.length === 0 ? (
            <Text style={ui.meta}>Belum ada kelas. Tambahkan kelas terlebih dahulu.</Text>
          ) : (
            <ChipRow>
              {classes.map((c) => (
                <Chip
                  key={c.id}
                  label={c.name}
                  selected={classId === c.id}
                  disabled={busy}
                  onPress={() => setClassId(c.id)}
                />
              ))}
            </ChipRow>
          )}
          <Field label="Nama praktikum" value={course} onChangeText={setCourse} editable={!busy} />
          <Text style={ui.fieldLabel}>Hari</Text>
          <ChipRow>
            {DAY_NAMES.map((n, i) => (
              <Chip key={n} label={n} selected={day === i + 1} disabled={busy} onPress={() => setDay(i + 1)} />
            ))}
          </ChipRow>
          <Field
            label="Jam mulai"
            value={start}
            onChangeText={setStart}
            editable={!busy}
            placeholder="08:00"
            hint="Format HH:MM"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
          />
          <Field
            label="Jam selesai"
            value={end}
            onChangeText={setEnd}
            editable={!busy}
            placeholder="09:40"
            hint="Format HH:MM, harus lebih besar dari jam mulai"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
          />
          <Field label="Ruangan" value={room} onChangeText={setRoom} editable={!busy} />
          <FormError message={error} />
          <Button
            label={editingId ? 'Simpan perubahan' : 'Tambah jadwal'}
            loading={busy}
            disabled={!isOnline || !classes.length || (!editingId && !lab.active)}
            onPress={submit}
          />
          {editingId ? (
            <Button label="Batal ubah" variant="secondary" disabled={busy} onPress={reset} />
          ) : null}
        </Card>
      </Section>

      <Notice message={notice} />

      <Section title={`Daftar jadwal (${schedules.length})`}>
        {schedules.length === 0 ? (
          <EmptyBox text="Belum ada jadwal." />
        ) : (
          schedules.map((s) => (
            <Card key={s.id}>
              <Text style={ui.cardTitle}>{s.course}</Text>
              <Text style={ui.line}>
                {classNames.get(s.classId) ?? s.classId} · {dayName(s.dayOfWeek)} ·{' '}
                {formatRange(s.startTime, s.endTime)}
              </Text>
              <Text style={ui.meta}>Ruangan: {s.room}</Text>
              <View style={ui.row}>
                <Button
                  label="Ubah"
                  variant="secondary"
                  accessibilityLabel={`Ubah jadwal ${s.course}`}
                  disabled={busy}
                  onPress={() => {
                    setEditingId(s.id);
                    setClassId(s.classId);
                    setCourse(s.course);
                    setDay(s.dayOfWeek);
                    setStart(s.startTime);
                    setEnd(s.endTime);
                    setRoom(s.room);
                    setError(null);
                    setNotice(null);
                    showForm();
                  }}
                />
                <Button
                  label="Hapus"
                  variant="danger"
                  accessibilityLabel={`Hapus jadwal ${s.course}`}
                  disabled={busy || !isOnline}
                  onPress={() => del.ask({ id: s.id, label: s.course })}
                />
              </View>
            </Card>
          ))
        )}
      </Section>
      {del.modal}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Panel sesi                                                          */
/* ------------------------------------------------------------------ */

function SessionPanel({
  classes,
  schedules,
  sessions,
  lab,
  write,
  showForm,
}: PanelActions & {
  classes: ClassDoc[];
  schedules: Schedule[];
  sessions: Session[];
  lab: LabLateConfig;
}) {
  const { busy, run, isOnline } = write;
  const [classId, setClassId] = useState('');
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => campusDate());
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const classNames = useMemo(() => new Map(classes.map((c) => [c.id, c.name])), [classes]);
  const classSchedules = schedules.filter((s) => s.classId === classId);

  function reset() {
    setClassId('');
    setScheduleId(null);
    setTitle('');
    setDate(campusDate());
    setStart('');
    setEnd('');
    setEditingId(null);
    setError(null);
  }

  const del = useDeleteFlow(write, 'Sesi', deleteSession, setNotice, (id) => {
    if (id === editingId) {
      reset();
    }
  });

  const submit = async () => {
    setNotice(null);
    const input = {
      classId,
      scheduleId,
      labId: lab.id,
      title,
      date: date.trim(),
      startTime: start.trim(),
      endTime: end.trim(),
    };
    const invalid = validateSessionInput(input);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (!classNames.has(classId)) {
      setError('Kelas yang dipilih tidak ada.');
      return;
    }
    setError(null);
    const result = await run(() =>
      editingId ? updateSession(editingId, input) : createSession(input),
    );
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setNotice(`Sesi "${title.trim()}" di ${lab.name} ${editingId ? 'diperbarui.' : 'ditambahkan (Belum dibuka).'}`);
    reset();
  };

  return (
    <>
      <Section title={editingId ? 'Ubah sesi' : 'Tambah sesi'}>
        <Card>
          <Text style={ui.fieldLabel}>Kelas</Text>
          {classes.length === 0 ? (
            <Text style={ui.meta}>Belum ada kelas. Tambahkan kelas terlebih dahulu.</Text>
          ) : (
            <ChipRow>
              {classes.map((c) => (
                <Chip
                  key={c.id}
                  label={c.name}
                  selected={classId === c.id}
                  disabled={busy}
                  onPress={() => {
                    if (c.id !== classId) {
                      setClassId(c.id);
                      setScheduleId(null);
                    }
                  }}
                />
              ))}
            </ChipRow>
          )}
          {classId ? (
            <>
              <Text style={ui.fieldLabel}>Jadwal (opsional)</Text>
              <ChipRow>
                <Chip
                  label="Tanpa jadwal"
                  selected={scheduleId === null}
                  disabled={busy}
                  onPress={() => setScheduleId(null)}
                />
                {classSchedules.map((s) => (
                  <Chip
                    key={s.id}
                    label={`${s.course} · ${dayName(s.dayOfWeek)} · ${s.startTime}–${s.endTime}`}
                    selected={scheduleId === s.id}
                    disabled={busy}
                    onPress={() => {
                      setScheduleId(s.id);
                      if (!editingId) {
                        setStart((value) => value || s.startTime);
                        setEnd((value) => value || s.endTime);
                      }
                    }}
                  />
                ))}
              </ChipRow>
            </>
          ) : null}
          <Field label="Judul sesi" value={title} onChangeText={setTitle} editable={!busy} placeholder="Contoh: Basis Data — Pertemuan 1" />
          <Field
            label="Tanggal"
            value={date}
            onChangeText={setDate}
            editable={!busy}
            placeholder={campusDate()}
            hint="Format YYYY-MM-DD"
            keyboardType="numbers-and-punctuation"
            maxLength={10}
          />
          <Field
            label="Jam mulai"
            value={start}
            onChangeText={setStart}
            editable={!busy}
            placeholder="08:00"
            hint="Format HH:MM"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
          />
          <Field
            label="Jam selesai"
            value={end}
            onChangeText={setEnd}
            editable={!busy}
            placeholder="09:40"
            hint="Format HH:MM, harus lebih besar dari jam mulai"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
          />
          <FormError message={error} />
          <Button
            label={editingId ? 'Simpan perubahan' : 'Tambah sesi'}
            loading={busy}
            disabled={!isOnline || !classes.length || (!editingId && !lab.active)}
            onPress={submit}
          />
          {editingId ? (
            <Button label="Batal ubah" variant="secondary" disabled={busy} onPress={reset} />
          ) : null}
        </Card>
      </Section>

      <Notice message={notice} />

      <Section title={`Daftar sesi (${sessions.length})`}>
        {sessions.length === 0 ? (
          <EmptyBox text="Belum ada sesi." />
        ) : (
          sessions.map((s) => (
            <Card key={s.id}>
              <Text style={ui.cardTitle}>{s.title}</Text>
              <Text style={ui.line}>
                {classNames.get(s.classId) ?? s.classId} · {longDate(s.date, true)} ·{' '}
                {formatRange(s.startTime, s.endTime)}
              </Text>
              <View style={ui.row}>
                <StatusBadge status={s.status} />
                {s.scheduleId ? <Tag text="Terhubung jadwal" /> : null}
              </View>
              <View style={ui.row}>
                <Button
                  label="Ubah"
                  variant="secondary"
                  accessibilityLabel={`Ubah sesi ${s.title}`}
                  disabled={busy}
                  onPress={() => {
                    setEditingId(s.id);
                    setClassId(s.classId);
                    setScheduleId(s.scheduleId);
                    setTitle(s.title);
                    setDate(s.date);
                    setStart(s.startTime);
                    setEnd(s.endTime);
                    setError(null);
                    setNotice(null);
                    showForm();
                  }}
                />
                <Button
                  label="Hapus"
                  variant="danger"
                  accessibilityLabel={`Hapus sesi ${s.title}`}
                  disabled={busy || !isOnline}
                  onPress={() => del.ask({ id: s.id, label: s.title })}
                />
              </View>
            </Card>
          ))
        )}
      </Section>
      {del.modal}
    </>
  );
}
