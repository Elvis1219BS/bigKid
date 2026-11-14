import { Stack } from 'expo-router';
import { stackOptions } from '@/components/ui';

export default function ClientLayout() {
  return (
    <Stack screenOptions={stackOptions}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="providers" options={{ title: 'Proveedores' }} />
      <Stack.Screen name="provider/[id]" options={{ title: 'Proveedor' }} />
      <Stack.Screen name="request/new" options={{ title: 'Nueva solicitud' }} />
      <Stack.Screen name="request/[id]" options={{ title: 'Solicitud' }} />
      <Stack.Screen name="addresses" options={{ title: 'Mis direcciones' }} />
    </Stack>
  );
}
