import { useRouter } from 'expo-router';
import { RoleNav } from '../components/role-screen';
import { useState } from 'react';
import { Action, Chips, FieldRow, SubpageHeader, SurfaceCard, sheet } from '../components/presensi-ui';

import {
    Modal,
    ScrollView,
    View,
    Text,
} from 'react-native';

import { useAslabMutation } from '../hooks/use-aslab';

import {
    movePraktikanToLab,
    type LabMember,
} from '../services/aslab';

import {
    type AslabLaboratorium,
} from '../services/laboratorium';

type AslabMemberTransferProps = {
  member: LabMember;
  fromLabId: string;
  laboratories: AslabLaboratorium[];
};

export default function AslabMemberTransfer({
  member,
  fromLabId,
  laboratories,
}: AslabMemberTransferProps) {
  const router = useRouter();
  const mutation = useAslabMutation();

  const [visible, setVisible] = useState(false);

  const [destinationId, setDestinationId] =
    useState<string | null>(null);

  const [confirming, setConfirming] =
    useState(false);

  const destinations = laboratories.filter(
    (lab) =>
      lab.id !== fromLabId &&
      lab.active,
  );

  const destination = destinations.find(
  (lab) => lab.id === destinationId,
);

if (destinationId !== null && !destination) {
  setDestinationId(null);
  setConfirming(false);
}
  const disabled =
    mutation.saving || !mutation.isOnline;

  function openModal() {
    if (disabled) return;

    setDestinationId(null);
    setConfirming(false);
    mutation.clearError();
    setVisible(true);
  }

  function closeModal() {
    if (mutation.saving) return;

    setVisible(false);
    setDestinationId(null);
    setConfirming(false);
    mutation.clearError();
  }

  async function handleTransfer() {
    if (
      disabled ||
      !confirming ||
      !destination
    ) {
      return;
    }

    try {
      await mutation.execute(() =>
        movePraktikanToLab(
          member.uid,
          fromLabId,
          destination.id,
        ),
      );

      setVisible(false);
      setDestinationId(null);
      setConfirming(false);
    } catch {
      // Error ditampilkan melalui mutation.error.
    }
  }

  return <>
    <Action title={`Pindah ${member.name}`} secondary disabled={disabled} onPress={openModal} />
    <Modal visible={visible} animationType="slide" onRequestClose={closeModal}>
      <View style={sheet.screen}>
      <SubpageHeader title={confirming?'Konfirmasi pindah':'Pindah anggota'} onBack={closeModal} />
      <ScrollView style={sheet.screen} contentContainerStyle={sheet.content}>
        <SurfaceCard icon="user" title={[member.name,member.classId].filter(Boolean).join(' · ')} subtitle={`Asal: ${laboratories.find(l=>l.id===fromLabId)?.name ?? fromLabId} · ${member.uid}`} />
        {confirming ? <FieldRow label="Lab tujuan" value={destination?.name ?? 'Tidak tersedia'} /> : <>
          <FieldRow label="Lab tujuan" value={destination?.name ?? 'Pilih laboratorium'} />
          <Chips items={destinations.map(l=>({key:l.id,label:l.name}))} value={destinationId ?? ''} onChange={id=>{if (!disabled) {setDestinationId(id);mutation.clearError();}}} />
          {!destinations.length && <Text style={sheet.note}>Belum ada laboratorium tujuan yang tersedia.</Text>}
        </>}
        <Text style={sheet.note}>Jadwal, sesi dan kelas praktikan tidak ikut dipindah.</Text>
        {!mutation.isOnline && <Text style={sheet.alert}>Perangkat sedang offline.</Text>}
        {!!mutation.error && <Text accessibilityRole="alert" style={sheet.alert}>{mutation.error}</Text>}
        <Action title={confirming?'Ya, pindahkan':'Konfirmasi pindah'} disabled={disabled || !destination} busy={mutation.saving} onPress={confirming ? handleTransfer : () => setConfirming(true)} />
        <Action secondary title={confirming?'Kembali':'Batal'} disabled={mutation.saving} onPress={confirming ? () => setConfirming(false) : closeModal} />
      </ScrollView>
      <RoleNav role="aslab" active="lab" onSelect={(key, href) => {
        if (mutation.saving) return;
        closeModal();
        if (key !== 'lab') router.navigate(href);
      }} />
      </View>
    </Modal>
  </>;
}
