import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, chip, Field, s } from '@/components/ui';
import { createRequest, errorMessage } from '@/lib/requests';
import { buildScheduledAt, HOURS, nextDays } from '@/lib/schedule';
import { useAuth } from '@/lib/session';
import { supabase } from '@/lib/supabase';

const uuid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const dayLabel = (d: Date) => d.toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short' });

export default function NewRequest() {
  const { provider, category, district } = useLocalSearchParams<{ provider: string; category: string; district: string }>();
  const router = useRouter();
  const uid = useAuth().session!.user.id;
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [day, setDay] = useState<Date | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [errs, setErrs] = useState<{ description?: string; address?: string; when?: string }>({});

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], quality: 0.6, allowsMultipleSelection: true, selectionLimit: 3 - photos.length,
    });
    if (!r.canceled) setPhotos((p) => [...p, ...r.assets.map((a) => a.uri)].slice(0, 3));
  };

  const submit = async () => {
    const when = buildScheduledAt(day, hour);
    const e = {
      description: description.trim() ? undefined : 'Describe lo que necesitas',
      address: address.trim() ? undefined : 'Ingresa la dirección',
      when: when ? undefined : 'Elige un día y una hora futura',
    };
    setErrs(e);
    if (e.description || e.address || !when) return;
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const paths: string[] = [];
      for (const uri of photos) {
        const path = `${uid}/${uuid()}.jpg`;
        const buf = await (await fetch(uri)).arrayBuffer();
        const { error } = await supabase.storage.from('request-photos').upload(path, buf, { contentType: 'image/jpeg' });
        if (error) throw error;
        paths.push(path);
      }
      await createRequest({
        providerId: provider, categoryId: Number(category), districtId: Number(district),
        description: description.trim(), address: address.trim(), scheduledAt: when.toISOString(), photoUrls: paths,
      });
      Alert.alert('Listo', 'Tu solicitud fue enviada');
      router.replace('/(client)/requests');
    } catch (x: any) {
      Alert.alert('Error', errorMessage(x));
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[s.screen, { justifyContent: 'flex-start' }]}>
      <Field label="¿Qué necesitas?" value={description} onChangeText={setDescription} multiline autoCapitalize="sentences" error={errs.description} />
      <Field label="Dirección" value={address} onChangeText={setAddress} autoCapitalize="sentences" error={errs.address} />
      <Text style={s.label}>Día</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {nextDays(new Date()).map((d) => (
          <Pressable key={d.getTime()} onPress={() => setDay(d)} style={chip(day?.getTime() === d.getTime())}>
            <Text style={{ color: day?.getTime() === d.getTime() ? '#fff' : '#000' }}>{dayLabel(d)}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.label}>Hora</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {HOURS.map((h) => (
          <Pressable key={h} onPress={() => setHour(h)} style={chip(hour === h)}>
            <Text style={{ color: hour === h ? '#fff' : '#000' }}>{h}:00</Text>
          </Pressable>
        ))}
      </View>
      {!!errs.when && <Text style={s.err}>{errs.when}</Text>}
      <Text style={s.label}>Fotos (máx. 3)</Text>
      <View style={s.row}>
        {photos.map((u) => (
          <Pressable key={u} onPress={() => setPhotos((p) => p.filter((x) => x !== u))}>
            <Image source={{ uri: u }} style={{ width: 80, height: 80, borderRadius: 8 }} />
          </Pressable>
        ))}
      </View>
      {photos.length > 0 && <Text style={{ color: '#666' }}>Toca una foto para quitarla</Text>}
      {photos.length < 3 && <Button title="Agregar foto" secondary disabled={busy} onPress={pick} />}
      <Button title={busy ? 'Enviando...' : 'Enviar solicitud'} disabled={busy} onPress={submit} />
    </ScrollView>
  );
}
