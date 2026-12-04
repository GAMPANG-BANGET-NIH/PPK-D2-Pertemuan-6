
import { useState } from 'react';
import { Action, Chips, SurfaceCard, UI, sheet } from '../components/presensi-ui';

import {
    ActivityIndicator,
    Text,
    TextInput,
    View,
} from 'react-native';

import {
    useAslabMutation,
    useLabMembers,
} from '../hooks/use-aslab';

import {
    addLabMember,
    validateLabMemberInput,
    type LabMemberInput,
    type LabMemberRole,
} from '../services/aslab';
import AslabMemberTransfer from './aslab-member-transfer';

import type {
    AslabLaboratorium,
} from '../services/laboratorium';
type AslabMembersProps = {
  adding: boolean;
  onAdd: () => void;
  onList: () => void;
  labId: string;
  active: boolean;
  laboratories?: AslabLaboratorium[];
};

export default function AslabMembers({
  labId,
  active,
  laboratories = [], adding, onAdd, onList,
}: AslabMembersProps) {
  const [role, setRole] =
    useState<LabMemberRole>('praktikan');

  const [uid, setUid] = useState('');
  const [name, setName] = useState('');
  const [classId, setClassId] = useState('');

  const [validationError, setValidationError] =
    useState<string | null>(null);

  const [success, setSuccess] =
    useState<string | null>(null);

  const members = useLabMembers(labId, role);
  const mutation = useAslabMutation();

  const disabled =
    mutation.saving ||
    !mutation.isOnline ||
    !active;

  function changeRole(nextRole: LabMemberRole) {
    if (mutation.saving) return;

    setRole(nextRole);
    setUid('');
    setName('');
    setClassId('');
    setValidationError(null);
    setSuccess(null);
    mutation.clearError();
  }

  async function handleAdd() {
    if (disabled) return;

    setValidationError(null);
    setSuccess(null);
    mutation.clearError();

    const input: LabMemberInput = {
      uid: uid.trim(),
      name: name.trim(),
      ...(role === 'praktikan'
        ? { classId: classId.trim() }
        : {}),
    };

    const error = validateLabMemberInput(
      input,
      role,
    );

    if (error) {
      setValidationError(error);
      return;
    }

    try {
      await mutation.execute(() =>
        addLabMember(labId, role, input),
      );

      setUid('');
      setName('');
      setClassId('');
      setSuccess('Anggota berhasil ditambahkan.');
      onList();
    } catch {
      // Error ditampilkan melalui mutation.error.
    }
  }

  return <>
    <Chips value={role} onChange={changeRole} items={[{key:'praktikan',label:'Praktikan'},{key:'asprak',label:'Asprak'}]} />
    {adding ? <>
      {([{label:'UID pengguna',value:uid,set:setUid},{label:'Nama lengkap',value:name,set:setName},...(role==='praktikan'?[{label:'Kelas',value:classId,set:setClassId}]:[])]).map(field =>
        <View key={field.label} style={sheet.panel}><Text style={sheet.label}>{field.label}</Text>
          <TextInput accessibilityLabel={field.label} placeholder={field.label} placeholderTextColor={UI.inkMuted} editable={!disabled} value={field.value} onChangeText={field.set} autoCapitalize="none" style={{fontSize:16,color:UI.ink,minHeight:36}} />
        </View>)}
      <Action title="Simpan anggota" disabled={disabled} busy={mutation.saving} onPress={handleAdd} />
      <Action title="Batal" secondary disabled={mutation.saving} onPress={onList} />
    </> : <>
      {members.loading ? <ActivityIndicator color={UI.primary} /> : members.error ? <Text style={sheet.alert} accessibilityRole="alert">{members.error}</Text> : <>
        {members.data.map(member => <View key={member.uid} style={{gap:4}}>
          <SurfaceCard icon="user" title={member.name} subtitle={[role === 'praktikan' ? 'Praktikan' : 'Asprak',member.classId,member.uid].filter(Boolean).join(' · ')} />
          {role==='praktikan' && <AslabMemberTransfer member={member} fromLabId={labId} laboratories={laboratories} />}
        </View>)}
        {!members.data.length && <Text style={sheet.note}>Belum ada anggota terdaftar.</Text>}
      </>}
      <Action title="Tambah anggota" disabled={disabled} onPress={onAdd} />
    </>}
    {!active && <Text style={sheet.alert}>Laboratorium sedang nonaktif.</Text>}
    {!mutation.isOnline && <Text style={sheet.alert}>Perangkat sedang offline.</Text>}
    {!!(validationError || mutation.error) && <Text accessibilityRole="alert" style={sheet.alert}>{validationError || mutation.error}</Text>}
    {!!success && <Text accessibilityLiveRegion="polite" style={sheet.note}>{success}</Text>}
  </>;
}
