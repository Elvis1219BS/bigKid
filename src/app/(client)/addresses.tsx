import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Field, colors, s } from '@/components/ui';
import { errorMessage, setDefaultAddress } from '@/lib/requests';
import { useAuth } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type Addr = { id: number; label: string; address: string; district_id: number; is_default: boolean };
type Dist = { id: number; name: string };

export default function Addresses() {
  const router = useRouter();
  const { session } = useAuth();
  const [addrs, setAddrs] = useState<Addr[]>([]);
  const [dists, setDists] = useState<Dist[]>([]);
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');
  const [reference, setReference] = useState('');
  const [district, setDistrict] = useState<number | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [a, d] = await Promise.all([
      supabase.from('client_addresses').select('id, label, address, district_id, is_default').order('created_at', { ascending: false }),
      supabase.from('districts').select('id, name').order('name'),
    ]);
    if (a.error || d.error) Alert.alert('Error', errorMessage((a.error ?? d.error)!));
    setAddrs(a.data ?? []);
    setDists(d.data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const guard = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e) { Alert.alert('Error', errorMessage(e as never)); }
    setBusy(false);
  };

  const choose = (id: number) => guard(async () => { await setDefaultAddress(id); router.back(); });
  const remove = (id: number) => guard(async () => {
    const { error } = await supabase.from('client_addresses').delete().eq('id', id);
    if (error) throw error;
    await load();
  });
  const add = () => guard(async () => {
    if (!label.trim() || !address.trim() || district === null || !session) return Alert.alert('Completa nombre, dirección y distrito');
    const { error } = await supabase.from('client_addresses').insert({
      client_id: session.user.id, label: label.trim(), address: address.trim(), district_id: district, reference: reference.trim() || null,
    });
    if (error) throw error;
    setLabel(''); setAddress(''); setReference(''); setDistrict(null); setQ('');
    await load();
  });

  const shown = dists.filter((d) => d.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8);
  const dname = (id: number) => dists.find((d) => d.id === id)?.name ?? '';

  return (
    <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={[s.screen, { justifyContent: 'flex-start' }]}>
      {addrs.map((a) => (
        <View key={a.id} style={[s.card, a.is_default && { borderColor: colors.ink, borderWidth: 2 }, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
          <Pressable style={{ flex: 1 }} onPress={() => choose(a.id)} disabled={busy}>
            <Text style={s.label}>{a.label}{a.is_default ? ' · Predeterminada' : ''}</Text>
            <Text style={s.muted}>{a.address} · {dname(a.district_id)}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => Alert.alert('Eliminar dirección', `¿Eliminar ${a.label}?`, [{ text: 'Volver', style: 'cancel' }, { text: 'Eliminar', style: 'destructive', onPress: () => remove(a.id) }])} disabled={busy}><Text style={s.err}>Eliminar</Text></Pressable>
        </View>
      ))}
      <Text style={[s.title, { fontSize: 20, marginTop: 8 }]}>Nueva dirección</Text>
      <Field label="Nombre (Casa, Trabajo)" maxLength={30} value={label} onChangeText={setLabel} autoCapitalize="sentences" />
      <Field label="Dirección" value={address} onChangeText={setAddress} autoCapitalize="sentences" />
      <Field label="Distrito" value={q} onChangeText={(v) => { setQ(v); setDistrict(null); }} placeholder="Buscar distrito" />
      {district === null && !!q && shown.map((d) => (
        <Pressable key={d.id} onPress={() => { setDistrict(d.id); setQ(d.name); }} style={s.card}><Text>{d.name}</Text></Pressable>
      ))}
      <Field label="Referencia (opcional)" value={reference} onChangeText={setReference} autoCapitalize="sentences" />
      <Button title="Guardar dirección" onPress={add} disabled={busy} />
    </ScrollView>
  );
}
