import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { tabOptions } from '@/components/ui';

const tab = (title: string, icon: string) => ({
  title,
  tabBarIcon: ({ color, size }: { color: ColorValue; size: number }) => <MaterialCommunityIcons name={icon as never} size={size} color={color as string} />,
});

export default function ClientTabs() {
  return (
    <Tabs screenOptions={tabOptions}>
      <Tabs.Screen name="index" options={{ ...tab('Inicio', 'home-outline'), headerShown: false }} />
      <Tabs.Screen name="tracking" options={tab('Seguimiento', 'progress-clock')} />
      <Tabs.Screen name="history" options={tab('Historial', 'history')} />
      <Tabs.Screen name="account" options={tab('Cuenta', 'account-outline')} />
    </Tabs>
  );
}
