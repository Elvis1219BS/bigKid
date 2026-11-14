import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { supabase } from '@/lib/supabase';

export async function registerPushToken(): Promise<void> {
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) return console.warn('push: falta extra.eas.projectId, se omite el registro');
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    await supabase.from('profiles').update({ expo_push_token: token }).eq('id', u.user.id);
  } catch (e) {
    console.warn('push: no se pudo registrar el token', e);
  }
}
