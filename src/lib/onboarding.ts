import { supabase } from '@/lib/supabase';

export async function privacyVersion(): Promise<string> {
  const { data, error } = await supabase.from('settings').select('privacy_policy_version').single();
  if (error) throw error;
  return data.privacy_policy_version;
}

/** Inserts the profiles row; a duplicate (retry after a failed provider insert) is fine. */
export async function insertProfile(role: 'cliente' | 'proveedor', fullName: string, phone: string) {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Sesión no válida');
  const { error } = await supabase.from('profiles').insert({
    id: u.user.id, role, full_name: fullName, phone, consent_version: await privacyVersion(),
  });
  if (error && error.code !== '23505') throw error;
  return u.user.id;
}
