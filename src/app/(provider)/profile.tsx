import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { Button, Field, s } from '@/components/ui';
import { parseAmount } from '@/lib/inbox';
import { errorMessage } from '@/lib/requests';
import { useAuth } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type Named = { id: number; name: string };

export default function Profile() {
  const uid = useAuth().session!.user.id;
  const [ready, setReady] = useState(false);
  const [bio, setBio] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [newPhoto, setNewPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [cats, setCats] = useState<Named[]>([]);
  const [dists, setDists] = useState<Named[]>([]);
  const [prices, setPrices] = useState<Record<number, string>>({}); // present key = category enabled
  const [selDists, setSelDists] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [p, c, d, ps, pd] = await Promise.all([
      supabase.from('providers').select('bio, photo_url').eq('profile_id', uid).maybeSingle(),
      supabase.from('categories').select('id, name').order('name'),
      supabase.from('districts').select('id, name').order('name'),
      supabase.from('provider_services').select('category_id, price_from').eq('provider_id', uid),
      supabase.from('provider_districts').select('district_id').eq('provider_id', uid),
    ]);
    const e = p.error ?? c.error ?? d.error ?? ps.error ?? pd.error;
    if (e) return Alert.alert('Error', errorMessage(e));
    setBio(p.data?.bio ?? '');
    setPhotoUrl(p.data?.photo_url ?? null);
    setCats(c.data ?? []);
    setDists(d.data ?? []);
    setPrices(Object.fromEntries((ps.data ?? []).map((x) => [x.category_id, String(x.price_from)])));
    setSelDists(new Set((pd.data ?? []).map((x) => x.district_id)));
    setReady(true);
  }, [uid]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1] });
    if (!r.canceled) setNewPhoto(r.assets[0]);
  };

  const save = async () => {
    const enabled = Object.keys(prices).map(Number);
    const parsed = enabled.map((id) => [id, parseAmount(prices[id])] as const);
    if (parsed.some(([, v]) => v === null)) return Alert.alert('Precio inválido', 'Ingresa un precio desde mayor a 0 en cada categoría elegida.');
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
      const up = await supabase.from('providers').update({ bio: bio.trim() || null, photo_url }).eq('profile_id', uid);
      if (up.error) throw up.error;

      // Sync join tables: upsert selected, delete the rest.
      const rows = parsed.map(([category_id, price_from]) => ({ provider_id: uid, category_id, price_from: price_from! }));
      if (rows.length) {
        const r = await supabase.from('provider_services').upsert(rows);
        if (r.error) throw r.error;
      }
      const dc = supabase.from('provider_services').delete().eq('provider_id', uid);
      const d1 = await (enabled.length ? dc.not('category_id', 'in', `(${enabled.join(',')})`) : dc);
      if (d1.error) throw d1.error;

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
      Alert.alert('Listo', 'Perfil guardado');
    } catch (e: any) {
      Alert.alert('Error', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!ready) return <ActivityIndicator style={{ flex: 1 }} />;
  const shown = newPhoto?.uri ?? photoUrl;
  return (
    <ScrollView contentContainerStyle={[s.screen, { justifyContent: 'flex-start' }]}>
      {shown && <Image source={{ uri: shown }} style={{ width: 96, height: 96, borderRadius: 48 }} />}
      <Button title="Cambiar foto" onPress={pick} secondary />
      <Field label="Descripción" value={bio} onChangeText={setBio} multiline autoCapitalize="sentences" />
      <Text style={s.label}>Servicios y precio desde (S/)</Text>
      {cats.map((c) => (
        <View key={c.id} style={s.row}>
          <Switch value={c.id in prices}
            onValueChange={(on) => setPrices((p) => { const n = { ...p }; if (on) n[c.id] = ''; else delete n[c.id]; return n; })} />
          <Text style={{ flex: 1 }}>{c.name}</Text>
          {c.id in prices && (
            <Field label="" accessibilityLabel={`Precio ${c.name}`} value={prices[c.id]} keyboardType="decimal-pad" placeholder="0"
              onChangeText={(t) => setPrices((p) => ({ ...p, [c.id]: t }))} />
          )}
        </View>
      ))}
      <Text style={s.label}>Distritos</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {dists.map((d) => {
          const on = selDists.has(d.id);
          return (
            <Pressable key={d.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
              onPress={() => setSelDists((p) => { const n = new Set(p); if (on) n.delete(d.id); else n.add(d.id); return n; })}
              style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: '#208AEF', backgroundColor: on ? '#208AEF' : 'transparent' }}>
              <Text style={{ color: on ? '#fff' : '#208AEF' }}>{d.name}</Text>
            </Pressable>
          );
        })}
      </View>
      <Button title={busy ? 'Guardando…' : 'Guardar'} onPress={save} disabled={busy} />
    </ScrollView>
  );
}
