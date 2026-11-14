import { View } from 'react-native';
import { Button } from '@/components/ui';
import { confirmDeleteAccount } from '@/lib/account';
import { supabase } from '@/lib/supabase';

export default function Settings() {
  return (
    <View style={{ padding: 20, gap: 12 }}>
      <Button title="Cerrar sesión" onPress={() => supabase.auth.signOut()} secondary />
      <Button title="Eliminar mi cuenta" onPress={confirmDeleteAccount} />
    </View>
  );
}
