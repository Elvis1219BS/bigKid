import { Stack } from 'expo-router';
import { stackOptions } from '@/components/ui';

export default function ProviderLayout() {
  return (
    <Stack screenOptions={stackOptions}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="request/[id]" options={{ title: 'Solicitud' }} />
    </Stack>
  );
}
