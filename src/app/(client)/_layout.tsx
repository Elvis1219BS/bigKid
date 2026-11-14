import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { tabOptions } from '@/components/ui';

const tab = (title: string, icon: string) => ({
  title,
  tabBarIcon: ({ color, size }: { color: ColorValue; size: number }) => <MaterialCommunityIcons name={icon as never} size={size} color={color as string} />,
});
const hidden = { href: null };

export default function ClientLayout() {
  return (
    <Tabs screenOptions={tabOptions}>
      <Tabs.Screen name="index" options={{ ...tab('Inicio', 'home-outline'), headerShown: false }} />
      <Tabs.Screen name="tracking" options={tab('Seguimiento', 'progress-clock')} />
      <Tabs.Screen name="history" options={tab('Historial', 'history')} />
      <Tabs.Screen name="account" options={tab('Cuenta', 'account-outline')} />
      <Tabs.Screen name="providers" options={{ ...hidden, title: 'Proveedores' }} />
      <Tabs.Screen name="provider/[id]" options={{ ...hidden, title: 'Proveedor' }} />
      <Tabs.Screen name="request/new" options={{ ...hidden, title: 'Nueva solicitud' }} />
      <Tabs.Screen name="request/[id]" options={{ ...hidden, title: 'Solicitud' }} />
      <Tabs.Screen name="addresses" options={{ ...hidden, title: 'Mis direcciones' }} />
    </Tabs>
  );
}
