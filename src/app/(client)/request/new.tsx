import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Field, chip, chipText, colors, s } from '@/components/ui';
import { createRequest, errorMessage } from '@/lib/requests';
import { buildScheduledAt, HOURS, nextDays } from '@/lib/schedule';
import { useAuth } from '@/lib/session';
import { supabase } from '@/lib/supabase';

const uuid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const dayLabel = (d: Date) => d.toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short' });

type Addr = { id: number; label: string; address: string; is_default: boolean };
type Photo = { uri: string; path?: string }; // path set = already uploaded (prefill)

export default function NewRequest() {
  const { offering, description: d0, photos: p0 } = useLocalSearchParams<{ offering: string; description?: string; photos?: string }>();
  const router = useRouter();
  const uid = useAuth().session!.user.id;
  const [off, setOff] = useState<{ name: string; price: number } | null>(null);
  const [addrs, setAddrs] = useState<Addr[]>([]);
  const [addrId, setAddrId] = useState<number | null>(null);
  const [description, setDescription] = useState(d0 ?? '');
  const [day, setDay] = useState<Date | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [errs, setErrs] = useState<{ description?: string; address?: string; when?: string }>({});

  useEffect(() => {
    (async () => {
      const o = await supabase.from('provider_offerings').select('name, price').eq('id', Number(offering)).maybeSingle();
      if (o.error || !o.data) { Alert.alert('Error', o.error ? errorMessage(o.error) : 'Este servicio ya no está disponible'); return router.back(); }
      setOff(o.data);
      let paths: string[] = [];
      try { paths = p0 ? JSON.parse(p0) : []; } catch { /* ignore bad param */ }
      if (paths.length) {
        const r = await supabase.storage.from('request-photos').createSignedUrls(paths, 3600);
        setPhotos((r.data ?? []).flatMap((x) => (x.signedUrl && x.path ? [{ uri: x.signedUrl, path: x.path }] : [])).slice(0, 3));
      }
    })();
  }, [offering, p0]);

  // Reload on focus so an address added in Mis direcciones shows up.
  useFocusEffect(useCallback(() => {
    supabase.from('client_addresses').select('id, label, address, is_default').order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) return Alert.alert('Error', errorMessage(error));
        setAddrs(data ?? []);
        setAddrId((cur) => cur ?? (data ?? []).find((a) => a.is_default)?.id ?? data?.[0]?.id ?? null);
      });
  }, []));

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], quality: 0.6, allowsMultipleSelection: true, selectionLimit: 3 - photos.length,
    });
    if (!r.canceled) setPhotos((p) => [...p, ...r.assets.map((a) => ({ uri: a.uri }))].slice(0, 3));
  };

  const submit = async () => {
    const when = buildScheduledAt(day, hour);
    const e = {
      description: description.trim() ? undefined : 'Describe lo que necesitas',
      address: addrId !== null ? undefined : 'Elige una dirección',
      when: when ? undefined : 'Elige un día y una hora futura',
    };
    setErrs(e);
    if (e.description || e.address || !when || addrId === null) return;
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const paths: string[] = [];
      for (const p of photos) {
        if (p.path) { paths.push(p.path); continue; }
        const path = `${uid}/${uuid()}.jpg`;
        const buf = await (await fetch(p.uri)).arrayBuffer();
        const { error } = await supabase.storage.from('request-photos').upload(path, buf, { contentType: 'image/jpeg' });
        if (error) throw error;
        paths.push(path);
      }
      const id = await createRequest({
        offeringId: Number(offering), description: description.trim(), addressId: addrId,
        scheduledAt: when.toISOString(), photoUrls: paths,
      });
      router.replace({ pathname: '/(client)/request/[id]', params: { id: String(id) } });
    } catch (x: any) {
      Alert.alert('Error', errorMessage(x));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  if (!off) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;
  return (
    <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={[s.screen, { justifyContent: 'flex-start' }]}>
      <View style={s.card}>
        <Text style={s.label}>{off.name}</Text>
        <Text style={s.muted}>S/ {off.price}</Text>
      </View>
      <Field label="¿Qué necesitas?" value={description} onChangeText={setDescription} multiline autoCapitalize="sentences" error={errs.description} />
      <Text style={s.label}>Dirección</Text>
      {addrs.map((a) => (
        <Pressable key={a.id} accessibilityRole="button" onPress={() => setAddrId(a.id)}
          style={[s.card, addrId === a.id && { borderColor: colors.ink, borderWidth: 2 }]}>
          <Text style={s.label}>{a.label}</Text>
          <Text style={s.muted}>{a.address}</Text>
        </Pressable>
      ))}
      <Button title="Agregar dirección" secondary onPress={() => router.push('/(client)/addresses')} />
      {!!errs.address && <Text style={s.err}>{errs.address}</Text>}
      <Text style={s.label}>Día</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {nextDays(new Date()).map((d) => (
          <Pressable key={d.getTime()} onPress={() => setDay(d)} style={chip(day?.getTime() === d.getTime())}>
            <Text style={chipText(day?.getTime() === d.getTime())}>{dayLabel(d)}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.label}>Hora</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {HOURS.map((h) => (
          <Pressable key={h} onPress={() => setHour(h)} style={chip(hour === h)}>
            <Text style={chipText(hour === h)}>{h}:00</Text>
          </Pressable>
        ))}
      </View>
      {!!errs.when && <Text style={s.err}>{errs.when}</Text>}
      <Text style={s.label}>Fotos (máx. 3)</Text>
      <View style={s.row}>
        {photos.map((p) => (
          <Pressable key={p.uri} onPress={() => setPhotos((x) => x.filter((y) => y !== p))}>
            <Image source={{ uri: p.uri }} style={{ width: 80, height: 80, borderRadius: 8 }} />
          </Pressable>
        ))}
      </View>
      {photos.length > 0 && <Text style={s.muted}>Toca una foto para quitarla</Text>}
      {photos.length < 3 && <Button title="Agregar foto" secondary disabled={busy} onPress={pick} />}
      <Button title={busy ? 'Enviando...' : 'Enviar solicitud'} disabled={busy} onPress={submit} />
    </ScrollView>
  );
}
