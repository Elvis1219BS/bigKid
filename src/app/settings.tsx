import { Alert, View } from 'react-native';
import { Button } from '@/components/ui';
import { supabase } from '@/lib/supabase';

export default function Settings() {
  const remove = async () => {
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) return Alert.alert('Error', 'No se pudo eliminar la cuenta. Inténtalo de nuevo.');
    await supabase.auth.signOut();
  };
  const confirm = () =>
    Alert.alert('Eliminar mi cuenta', 'Esta acción es permanente. ¿Deseas continuar?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: remove },
    ]);
  return (
    <View style={{ padding: 20, gap: 12 }}>
      <Button title="Cerrar sesión" onPress={() => supabase.auth.signOut()} secondary />
      <Button title="Eliminar mi cuenta" onPress={confirm} />
    </View>
  );
}
