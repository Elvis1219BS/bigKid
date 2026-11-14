import AsyncStorage from '@react-native-async-storage/async-storage';
import { Link, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, chip, s } from '@/components/ui';
import { errorMessage } from '@/lib/requests';
import { supabase } from '@/lib/supabase';

type Cat = { id: number; name: string; icon: string | null };
type Dist = { id: number; name: string };

export default function ClientHome() {
  const router = useRouter();
  const [cats, setCats] = useState<Cat[] | null>(null);
  const [dists, setDists] = useState<Dist[]>([]);
  const [district, setDistrict] = useState<number | null>(null);
  const [cat, setCat] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      const [c, d] = await Promise.all([
        supabase.from('categories').select('id, name, icon').order('name'),
        supabase.from('districts').select('id, name').order('name'),
      ]);
      if (c.error || d.error) Alert.alert('Error', errorMessage((c.error ?? d.error)!));
      setCats(c.data ?? []);
      setDists(d.data ?? []);
      try {
        const v = await AsyncStorage.getItem('lastDistrictId');
        if (v && (d.data ?? []).some((x) => x.id === Number(v))) setDistrict(Number(v));
      } catch {}
    })();
  }, []);

  const pickDistrict = (id: number) => {
    setDistrict(id);
    AsyncStorage.setItem('lastDistrictId', String(id)).catch(() => {});
  };

  if (!cats) return <ActivityIndicator style={{ flex: 1 }} />;
  return (
    <ScrollView contentContainerStyle={[s.screen, { justifyContent: 'flex-start' }]}>
      <View style={s.row}>
        <Link href="/(client)/requests">Mis solicitudes</Link>
        <Link href="/settings">Ajustes</Link>
      </View>
      <Text style={s.label}>¿En qué distrito estás?</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {dists.map((d) => (
          <Pressable key={d.id} onPress={() => pickDistrict(d.id)} style={chip(district === d.id)}>
            <Text style={{ color: district === d.id ? '#fff' : '#000' }}>{d.name}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.label}>¿Qué servicio necesitas?</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {cats.map((c) => (
          <Pressable key={c.id} onPress={() => setCat(c.id)} style={[chip(cat === c.id), { minWidth: '45%' }]}>
            <Text style={{ color: cat === c.id ? '#fff' : '#000' }}>{c.icon ? `${c.icon} ` : ''}{c.name}</Text>
          </Pressable>
        ))}
      </View>
      <Button title="Buscar proveedores" disabled={district === null || cat === null}
        onPress={() => router.push({ pathname: '/(client)/providers', params: { category: String(cat), district: String(district) } })} />
    </ScrollView>
  );
}
