import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, Text, View } from 'react-native';
import { colors, s } from '@/components/ui';
import { errorMessage, searchProviders } from '@/lib/requests';
import { supabase } from '@/lib/supabase';

type Row = NonNullable<Awaited<ReturnType<typeof searchProviders>>>[number];

export default function Providers() {
  const { category, district, description, photos } = useLocalSearchParams<{ category: string; district: string; description?: string; photos?: string }>();
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [dname, setDname] = useState('tu distrito');
  const [err, setErr] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, d] = await Promise.all([
        searchProviders(Number(category), Number(district)),
        supabase.from('districts').select('name').eq('id', Number(district)).maybeSingle(),
      ]);
      setRows(r);
      if (d.data) setDname(d.data.name);
      setErr('');
    } catch (e: any) { setErr(errorMessage(e)); }
  }, [category, district]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!rows && !err) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;
  return (
    <FlatList
      data={rows ?? []}
      keyExtractor={(r) => r.provider_id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      contentContainerStyle={{ padding: 20, gap: 8 }}
      ListHeaderComponent={err ? <Text style={s.err}>{err}</Text> : undefined}
      ListEmptyComponent={err ? undefined : <Text>Aún no hay proveedores en {dname}</Text>}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" style={[s.row, s.card]}
          onPress={() => router.push({ pathname: '/(client)/provider/[id]', params: { id: item.provider_id, category, district, description, photos } })}>
          {item.photo_url ? <Image source={{ uri: item.photo_url }} style={{ width: 56, height: 56, borderRadius: 28 }} />
            : <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.border }} />}
          <View style={{ flex: 1 }}>
            <Text style={s.label}>{item.display_name}</Text>
            <Text>Desde S/ {item.min_price}{item.visit_fee != null ? ` · Visita S/ ${item.visit_fee}` : ''}</Text>
            <Text style={s.muted}>
              {item.review_count > 0 ? `★ ${Number(item.avg_rating).toFixed(1)} (${item.review_count})` : 'Sin reseñas aún'}
            </Text>
          </View>
        </Pressable>
      )}
    />
  );
}
