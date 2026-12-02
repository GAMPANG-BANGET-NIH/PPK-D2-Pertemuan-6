import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { Derived, Palette } from '@/constants/design';

/**
 * Bottom navigation native (DESIGN.md Bab 7.5): permukaan putih,
 * item aktif orange dengan indikator pil orangeTint, nonaktif inkDisabled.
 */
export default function AppTabs() {
  return (
    <NativeTabs
      backgroundColor={Palette.white}
      indicatorColor={Derived.orangeTint}
      labelStyle={{
        selected: { color: Palette.orange },
        default: { color: Derived.inkDisabled },
      }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Beranda</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/home.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="explore">
        <NativeTabs.Trigger.Label>Jelajah</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/explore.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
