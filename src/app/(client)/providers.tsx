import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { s } from '@/components/ui';
import { errorMessage, searchProviders } from '@/lib/requests';

type Row = NonNullable<Awaited<ReturnType<typeof searchProviders>>>[number];

export default function Providers() {
  const { category, district } = useLocalSearchParams<{ category: string; district: string }>();
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await searchProviders(Number(category), Number(district)));
      setErr('');
    } catch (e: any) { setErr(errorMessage(e)); }
  }, [category, district]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!rows && !err) return <ActivityIndicator style={{ flex: 1 }} />;
  return (
    <FlatList
      data={rows ?? []}
      keyExtractor={(r) => r.provider_id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      contentContainerStyle={{ padding: 20, gap: 8 }}
      ListHeaderComponent={err ? <Text style={s.err}>{err}</Text> : undefined}
      ListEmptyComponent={<Text>Aún no hay proveedores en tu distrito para este servicio</Text>}
      renderItem={({ item }) => (
        <Pressable onPress={() => router.push({ pathname: '/(client)/provider/[id]', params: { id: item.provider_id, category, district } })}
          style={[s.row, { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12 }]}>
          {item.photo_url ? <Image source={{ uri: item.photo_url }} style={{ width: 56, height: 56, borderRadius: 28 }} />
            : <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#eee' }} />}
          <View style={{ flex: 1 }}>
            <Text style={s.label}>{item.display_name}</Text>
            <Text>Desde S/ {item.price_from}</Text>
            <Text style={{ color: '#666' }}>
              {item.review_count > 0 ? `★ ${Number(item.avg_rating).toFixed(1)} (${item.review_count})` : 'Sin reseñas aún'}
            </Text>
          </View>
        </Pressable>
      )}
    />
  );
}
