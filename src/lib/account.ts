import { Alert } from 'react-native';
import { supabase } from '@/lib/supabase';

export function confirmDeleteAccount() {
  const remove = async () => {
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) return Alert.alert('Error', 'No se pudo eliminar la cuenta. Inténtalo de nuevo.');
    await supabase.auth.signOut();
  };
  Alert.alert('Eliminar mi cuenta', 'Esta acción es permanente. ¿Deseas continuar?', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar', style: 'destructive', onPress: remove },
  ]);
}
