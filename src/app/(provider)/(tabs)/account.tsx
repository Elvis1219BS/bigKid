import * as ImagePicker from 'expo-image-picker';
import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Field, chip, chipText, colors, s } from '@/components/ui';
import { confirmDeleteAccount } from '@/lib/account';
import { parseAmount } from '@/lib/inbox';
import { errorMessage, getMyProviderContact } from '@/lib/requests';
import { useAuth } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { normalizePeruPhone } from '@/lib/validators';

type Named = { id: number; name: string };
const MAX_FEE = 1000;

export default function ProviderAccount() {
  const uid = useAuth().session!.user.id;
  const [ready, setReady] = useState(false);
  const [bio, setBio] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [fee, setFee] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [newPhoto, setNewPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [dists, setDists] = useState<Named[]>([]);
  const [selDists, setSelDists] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, d, pd, contact] = await Promise.all([
        supabase.from('providers').select('bio, photo_url, visit_fee').eq('profile_id', uid).maybeSingle(),
        supabase.from('districts').select('id, name').order('name'),
        supabase.from('provider_districts').select('district_id').eq('provider_id', uid),
        getMyProviderContact(), // whatsapp is not selectable directly
      ]);
      const e = p.error ?? d.error ?? pd.error;
      if (e) throw e;
      setBio(p.data?.bio ?? '');
      setPhotoUrl(p.data?.photo_url ?? null);
      setFee(p.data?.visit_fee != null ? String(p.data.visit_fee) : '');
      setWhatsapp(contact?.[0]?.whatsapp ?? '');
      setDists(d.data ?? []);
      setSelDists(new Set((pd.data ?? []).map((x) => x.district_id)));
      setReady(true);
    } catch (e: any) { Alert.alert('Error', errorMessage(e)); }
  }, [uid]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1] });
    if (!r.canceled) setNewPhoto(r.assets[0]);
  };

  const save = async () => {
    const wa = whatsapp.trim() ? normalizePeruPhone(whatsapp) : null;
    if (whatsapp.trim() && !wa) return Alert.alert('WhatsApp inválido', 'Usa un celular peruano de 9 dígitos');
    const visit_fee = fee.trim() ? parseAmount(fee) : null;
    if (fee.trim() && (visit_fee === null || visit_fee > MAX_FEE)) return Alert.alert('Costo de visita inválido', `Ingresa un monto entre 0 y S/ ${MAX_FEE}`);
    setBusy(true);
    try {
      let photo_url = photoUrl;
      if (newPhoto) {
        const path = `${uid}/${Date.now()}.jpg`; // new name each time: avatars is insert-only
        const body = await (await fetch(newPhoto.uri)).arrayBuffer();
        const { error } = await supabase.storage.from('avatars').upload(path, body, { contentType: newPhoto.mimeType ?? 'image/jpeg' });
        if (error) throw error;
        photo_url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
      }
      const up = await supabase.from('providers').update({ bio: bio.trim() || null, photo_url, whatsapp: wa, visit_fee }).eq('profile_id', uid);
      if (up.error) throw up.error;

      const ids = [...selDists];
      if (ids.length) {
        const r = await supabase.from('provider_districts').upsert(ids.map((district_id) => ({ provider_id: uid, district_id })));
        if (r.error) throw r.error;
      }
      const dd = supabase.from('provider_districts').delete().eq('provider_id', uid);
      const d2 = await (ids.length ? dd.not('district_id', 'in', `(${ids.join(',')})`) : dd);
      if (d2.error) throw d2.error;

      setPhotoUrl(photo_url);
      setNewPhoto(null);
      if (wa) setWhatsapp(wa);
      Alert.alert('Listo', 'Perfil guardado');
    } catch (e: any) {
      Alert.alert('Error', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!ready) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;
  const shown = newPhoto?.uri ?? photoUrl;
  return (
    <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={[s.screen, { justifyContent: 'flex-start' }]}>
      {shown && <Image source={{ uri: shown }} style={{ width: 96, height: 96, borderRadius: 48 }} />}
      <Button title="Cambiar foto" onPress={pick} secondary />
      <Field label="Descripción" value={bio} onChangeText={setBio} multiline autoCapitalize="sentences" />
      <Field label="WhatsApp comercial (opcional)" value={whatsapp} onChangeText={setWhatsapp} keyboardType="phone-pad" placeholder="9XXXXXXXX" />
      <Field label="Costo de visita técnica (S/, opcional)" value={fee} onChangeText={setFee} keyboardType="decimal-pad" placeholder="0" />
      <Text style={s.label}>Distritos</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {dists.map((d) => {
          const on = selDists.has(d.id);
          return (
            <Pressable key={d.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
              onPress={() => setSelDists((p) => { const n = new Set(p); if (on) n.delete(d.id); else n.add(d.id); return n; })}
              style={chip(on)}>
              <Text style={chipText(on)}>{d.name}</Text>
            </Pressable>
          );
        })}
      </View>
      <Button title={busy ? 'Guardando…' : 'Guardar'} onPress={save} disabled={busy} />
      <Link href="/settings" style={[s.card, s.label]}>Ajustes</Link>
      <Button title="Cerrar sesión" onPress={() => supabase.auth.signOut()} secondary />
      <Button title="Eliminar mi cuenta" onPress={confirmDeleteAccount} />
    </ScrollView>
  );
}
