import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button, colors } from '@/components/ui';
import { registerPushToken } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { SessionProvider, useAuth } from '@/lib/session';

function Gate() {
  const { session, role, providerMissing, loading, error, refresh } = useAuth();
  useEffect(() => {
    if (role) registerPushToken();
  }, [role]);
  if (loading) return <ActivityIndicator color={colors.ink} style={{ flex: 1, backgroundColor: colors.paper }} />;
  if (error)
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 20, gap: 12, backgroundColor: colors.paper }}>
        <Text style={{ fontSize: 18, color: colors.ink }}>No pudimos cargar tu cuenta.</Text>
        <Button title="Reintentar" onPress={refresh} />
        <Button title="Cerrar sesión" onPress={() => supabase.auth.signOut()} secondary />
      </View>
    );
  const provider = role === 'proveedor' && !providerMissing;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }}>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Protected guard={!!session && (!role || providerMissing)}>
        <Stack.Screen name="onboarding/role" />
        <Stack.Screen name="onboarding/client" />
        <Stack.Screen name="onboarding/provider" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'cliente'}>
        <Stack.Screen name="(client)" />
      </Stack.Protected>
      <Stack.Protected guard={provider}>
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
