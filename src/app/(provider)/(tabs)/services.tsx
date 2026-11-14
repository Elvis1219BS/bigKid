import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { Button, Field, chip, chipText, colors, s } from '@/components/ui';
import { amountError } from '@/lib/inbox';
import { errorMessage } from '@/lib/requests';
import { useAuth } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type Offering = { id: number; category_id: number; name: string; price: number; description: string | null; active: boolean };
type Form = { id?: number; category_id: number | null; name: string; price: string; description: string };
const EMPTY: Form = { category_id: null, name: '', price: '', description: '' };

export default function Services() {
  const uid = useAuth().session!.user.id;
  const [items, setItems] = useState<Offering[] | null>(null);
  const [cats, setCats] = useState<{ id: number; name: string }[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [o, c] = await Promise.all([
      supabase.from('provider_offerings').select('id, category_id, name, price, description, active').eq('provider_id', uid).order('created_at', { ascending: false }),
      supabase.from('categories').select('id, name').order('name'),
    ]);
    const e = o.error ?? c.error;
    if (e) return Alert.alert('Error', errorMessage(e));
    setItems(o.data ?? []);
    setCats(c.data ?? []);
  }, [uid]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggle = async (o: Offering, active: boolean) => {
    const { error } = await supabase.from('provider_offerings').update({ active }).eq('id', o.id);
    if (error) Alert.alert('Error', errorMessage(error));
    load();
  };

  const save = async () => {
    if (!form) return;
    const name = form.name.trim();
    if (form.category_id === null) return Alert.alert('Falta la categoría', 'Elige una categoría');
    if (name.length < 3 || name.length > 60) return Alert.alert('Nombre inválido', 'Entre 3 y 60 caracteres');
    const bad = amountError(form.price);
    if (bad) return Alert.alert('Precio inválido', bad);
    const row = { category_id: form.category_id, name, price: Number(form.price.trim().replace(',', '.')), description: form.description.trim() || null };
    setBusy(true);
    const { error } = form.id
      ? await supabase.from('provider_offerings').update(row).eq('id', form.id)
      : await supabase.from('provider_offerings').insert({ ...row, provider_id: uid });
    setBusy(false);
    if (error) return Alert.alert('Error', errorMessage(error));
    setForm(null);
    load();
  };

  if (!items) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;

  if (form) {
    return (
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={[s.screen, { justifyContent: 'flex-start' }]}>
        <Text style={s.title}>{form.id ? 'Editar servicio' : 'Nuevo servicio'}</Text>
        <Text style={s.label}>Categoría</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {cats.map((c) => {
            const on = form.category_id === c.id;
            return (
              <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ selected: on }} style={chip(on)}
                onPress={() => setForm({ ...form, category_id: c.id })}>
                <Text style={chipText(on)}>{c.name}</Text>
              </Pressable>
            );
          })}
        </View>
        <Field label="Nombre" value={form.name} maxLength={60} autoCapitalize="sentences" onChangeText={(name) => setForm({ ...form, name })} />
        <Field label="Precio (S/)" value={form.price} keyboardType="decimal-pad" onChangeText={(price) => setForm({ ...form, price })} />
        <Field label="Descripción (opcional)" value={form.description} maxLength={300} multiline autoCapitalize="sentences"
          onChangeText={(description) => setForm({ ...form, description })} />
        <Button title={busy ? 'Guardando…' : 'Guardar'} disabled={busy} onPress={save} />
        <Button title="Cancelar" secondary onPress={() => setForm(null)} />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 8 }}>
      <Button title="Agregar servicio" onPress={() => setForm(EMPTY)} />
      {!items.length && <Text style={s.muted}>Aún no tienes servicios. Agrega uno para recibir solicitudes.</Text>}
      {items.map((o) => (
        <View key={o.id} style={[s.card, s.row]}>
          <Pressable accessibilityRole="button" style={{ flex: 1, gap: 2 }}
            onPress={() => setForm({ id: o.id, category_id: o.category_id, name: o.name, price: String(o.price), description: o.description ?? '' })}>
            <Text style={[s.label, !o.active && { color: colors.muted }]}>{o.name}</Text>
            <Text style={s.muted}>S/ {o.price} · {cats.find((c) => c.id === o.category_id)?.name ?? ''}{o.active ? '' : ' · Inactivo'}</Text>
          </Pressable>
          <Switch accessibilityLabel={`Activar ${o.name}`} trackColor={{ true: colors.ink, false: colors.border }} thumbColor={colors.card}
            value={o.active} onValueChange={(v) => toggle(o, v)} />
        </View>
      ))}
    </ScrollView>
  );
}
