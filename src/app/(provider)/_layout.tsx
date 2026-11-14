import { Stack } from 'expo-router';

export default function ProviderLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: 'Solicitudes' }} />
      <Stack.Screen name="profile" options={{ title: 'Mi perfil' }} />
      <Stack.Screen name="request/[id]" options={{ title: 'Solicitud' }} />
    </Stack>
  );
}
