import { Stack } from 'expo-router';
import { stackOptions } from '@/components/ui';

export default function ProviderLayout() {
  return (
    <Stack screenOptions={stackOptions}>
      <Stack.Screen name="index" options={{ title: 'Solicitudes' }} />
      <Stack.Screen name="profile" options={{ title: 'Mi perfil' }} />
      <Stack.Screen name="request/[id]" options={{ title: 'Solicitud' }} />
    </Stack>
  );
}
