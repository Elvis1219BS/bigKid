import { useRouter } from 'expo-router';
import { ScrollView, Text } from 'react-native';
import { Button, s } from '@/components/ui';

export default function Role() {
  const router = useRouter();
  return (
    <ScrollView contentContainerStyle={s.screen}>
      <Text style={s.title}>¿Cómo quieres usar BigKid?</Text>
      <Button title="Busco un servicio (cliente)" onPress={() => router.push('/onboarding/client')} />
      <Button title="Ofrezco servicios (proveedor)" onPress={() => router.push('/onboarding/provider')} secondary />
    </ScrollView>
  );
}
