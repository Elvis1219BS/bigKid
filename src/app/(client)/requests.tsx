import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text } from 'react-native';
import { colors, s } from '@/components/ui';
import { errorMessage, statusLabel, type RequestStatus } from '@/lib/requests';
import { supabase } from '@/lib/supabase';

type Row = { id: string; description: string; scheduled_at: string; status: RequestStatus };

export default function MyRequests() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('service_requests')
      .select('id, description, scheduled_at, status').order('created_at', { ascending: false });
    setErr(error ? errorMessage(error) : '');
    if (data) setRows(data);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!rows && !err) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;
  return (
    <FlatList
      data={rows ?? []}
      keyExtractor={(r) => r.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      contentContainerStyle={{ padding: 20, gap: 8 }}
      ListHeaderComponent={err ? <Text style={s.err}>{err}</Text> : undefined}
      ListEmptyComponent={<Text>Aún no tienes solicitudes.</Text>}
      renderItem={({ item }) => (
        <Pressable onPress={() => router.push({ pathname: '/(client)/request/[id]', params: { id: item.id } })}
          style={[s.card, { gap: 4 }]}>
          <Text numberOfLines={2}>{item.description}</Text>
          <Text style={s.muted}>{new Date(item.scheduled_at).toLocaleString('es-PE')} · {statusLabel(item.status)}</Text>
        </Pressable>
      )}
    />
  );
}
