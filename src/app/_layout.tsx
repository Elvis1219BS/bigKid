import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator } from 'react-native';
import { registerPushToken } from '@/lib/push';
import { SessionProvider, useAuth } from '@/lib/session';

function Gate() {
  const { session, role, loading } = useAuth();
  useEffect(() => {
    if (role) registerPushToken();
  }, [role]);
  if (loading) return <ActivityIndicator style={{ flex: 1 }} />;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Protected guard={!!session && !role}>
        <Stack.Screen name="onboarding/role" />
        <Stack.Screen name="onboarding/client" />
        <Stack.Screen name="onboarding/provider" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'cliente'}>
        <Stack.Screen name="(client)" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'proveedor'}>
        <Stack.Screen name="(provider)" />
      </Stack.Protected>
      <Stack.Protected guard={!!role}>
        <Stack.Screen name="settings" options={{ headerShown: true, title: 'Ajustes' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <Gate />
    </SessionProvider>
  );
}
