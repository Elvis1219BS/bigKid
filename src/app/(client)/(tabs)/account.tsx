import { Link } from 'expo-router';
import { View } from 'react-native';
import { Button, s } from '@/components/ui';
import { confirmDeleteAccount } from '@/lib/account';
import { supabase } from '@/lib/supabase';

export default function Account() {
  return (
    <View style={{ padding: 20, gap: 12 }}>
      <Link href="/(client)/addresses" style={[s.card, s.label]}>Mis direcciones</Link>
      <Button title="Cerrar sesión" onPress={() => supabase.auth.signOut()} secondary />
      <Button title="Eliminar mi cuenta" onPress={confirmDeleteAccount} />
    </View>
  );
}
