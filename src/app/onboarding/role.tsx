import { Redirect, useRouter } from 'expo-router';
import { ScrollView, Text } from 'react-native';
import { Button, s } from '@/components/ui';
import { confirmDeleteAccount } from '@/lib/account';
import { useAuth } from '@/lib/session';
import { supabase } from '@/lib/supabase';

export default function Role() {
  const router = useRouter();
  const { role } = useAuth();
  // Profile exists but providers row is missing: resume provider onboarding.
  if (role === 'proveedor') return <Redirect href="/onboarding/provider" />;
  return (
    <ScrollView contentContainerStyle={s.screen}>
      <Text style={s.title}>¿Cómo quieres usar BigKid?</Text>
      <Button title="Busco un servicio (cliente)" onPress={() => router.push('/onboarding/client')} />
      <Button title="Ofrezco servicios (proveedor)" onPress={() => router.push('/onboarding/provider')} secondary />
      <Button title="Cerrar sesión" onPress={() => supabase.auth.signOut()} secondary />
      <Button title="Eliminar cuenta" onPress={confirmDeleteAccount} secondary />
    </ScrollView>
  );
}
