import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { tabOptions } from '@/components/ui';

const tab = (title: string, icon: string) => ({
  title,
  tabBarIcon: ({ color, size }: { color: ColorValue; size: number }) => <MaterialCommunityIcons name={icon as never} size={size} color={color as string} />,
});

export default function ProviderLayout() {
  return (
    <Tabs screenOptions={tabOptions}>
      <Tabs.Screen name="index" options={tab('Solicitudes', 'inbox-outline')} />
      <Tabs.Screen name="active" options={tab('En curso', 'progress-wrench')} />
      <Tabs.Screen name="services" options={tab('Servicios', 'toolbox-outline')} />
      <Tabs.Screen name="account" options={tab('Cuenta', 'account-outline')} />
      <Tabs.Screen name="request/[id]" options={{ href: null, title: 'Solicitud' }} />
    </Tabs>
  );
}
