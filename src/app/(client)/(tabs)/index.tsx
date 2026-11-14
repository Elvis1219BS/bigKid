import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { BgCircles, Cube, colors } from '@/components/ui';
import { categoryIcon } from '@/lib/categoryIcons';
import { homeTarget } from '@/lib/home';
import { errorMessage } from '@/lib/requests';
import { useAuth } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type Cat = { id: number; name: string };
type Addr = { id: number; label: string; address: string; district_id: number; is_default: boolean };

export default function ClientHome() {
  const router = useRouter();
  const { session } = useAuth();
  const [cats, setCats] = useState<Cat[] | null>(null);
  const [addrs, setAddrs] = useState<Addr[]>([]);
  const [name, setName] = useState('');

  useFocusEffect(useCallback(() => {
    (async () => {
      const [c, a, p] = await Promise.all([
        supabase.from('categories').select('id, name').order('name'),
        supabase.from('client_addresses').select('id, label, address, district_id, is_default').order('created_at', { ascending: false }),
        supabase.from('profiles').select('full_name').eq('id', session?.user.id ?? '').maybeSingle(),
      ]);
      const err = c.error ?? a.error;
      if (err) Alert.alert('Error', errorMessage(err));
      setCats(c.data ?? []);
      setAddrs(a.data ?? []);
      setName((p.data?.full_name ?? '').split(' ')[0]);
    })();
  }, [session?.user.id]));

  if (!cats) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;
  const def = addrs.find((x) => x.is_default) ?? addrs[0];
  const pick = (id: number) => {
    if (homeTarget(addrs.length) === 'add_address' || !def) return router.push('/(client)/addresses');
    router.push({ pathname: '/(client)/providers', params: { category: String(id), district: String(def.district_id) } });
  };
  const rows: Cat[][] = [];
  for (let i = 0; i < cats.length; i += 2) rows.push(cats.slice(i, i + 2));

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <BgCircles />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <View style={{ backgroundColor: colors.ink, borderRadius: 20, padding: 20, paddingTop: 48, gap: 6, overflow: 'hidden' }}>
          <View pointerEvents="none" style={{ position: 'absolute', top: -50, right: -50, width: 160, height: 160, borderRadius: 80, borderWidth: 22, borderColor: colors.paper, opacity: 0.1 }} />
          <Text style={{ color: colors.paper, fontSize: 24, fontWeight: '700' }}>Hola{name ? `, ${name}` : ''}</Text>
          <Text style={{ color: colors.border }}>¿Qué necesitas arreglar hoy?</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/(client)/addresses')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 12, padding: 12 }}>
            <MaterialCommunityIcons name="map-marker-outline" size={20} color={colors.paper} />
            <Text style={{ flex: 1, color: colors.paper }} numberOfLines={1}>
              {def ? `${def.label} · ${def.address}` : 'Agrega tu dirección'}
            </Text>
            <MaterialCommunityIcons name="chevron-down" size={20} color={colors.paper} />
          </Pressable>
        </View>
        {rows.map((r) => (
          <View key={r[0].id} style={{ flexDirection: 'row', gap: 12 }}>
            {r.map((c) => <Cube key={c.id} icon={categoryIcon(c.name)} label={c.name} onPress={() => pick(c.id)} />)}
            {r.length === 1 && <View style={{ flex: 1 }} />}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
