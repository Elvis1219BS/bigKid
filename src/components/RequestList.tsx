import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text } from 'react-native';
import { colors, s } from '@/components/ui';
import { errorMessage, isActive, statusLabel, type RequestStatus } from '@/lib/requests';
import { supabase } from '@/lib/supabase';

type Row = { id: string; status: RequestStatus; offering_name: string | null; description: string; scheduled_at: string; created_at: string };

// Own requests, active (tracking) or finished (history). Explicit columns: never select('*').
export function RequestList({ active, empty }: { active: boolean; empty: string }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState('');

  useFocusEffect(useCallback(() => {
    (async () => {
      const { data, error } = await supabase.from('service_requests')
        .select('id, status, offering_name, description, scheduled_at, created_at').order('created_at', { ascending: false });
      if (error) setErr(errorMessage(error));
      else { setErr(''); setRows((data ?? []).filter((r) => isActive(r.status) === active)); }
    })();
  }, [active]));

  if (!rows && !err) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;
  return (
    <FlatList data={rows ?? []} keyExtractor={(r) => r.id} contentContainerStyle={{ padding: 20, gap: 8 }}
      ListHeaderComponent={err ? <Text style={s.err}>{err}</Text> : undefined}
      ListEmptyComponent={err ? undefined : <Text style={s.muted}>{empty}</Text>}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" style={[s.card, { gap: 2 }]}
          onPress={() => router.push({ pathname: '/(client)/request/[id]', params: { id: item.id } })}>
          <Text style={s.label}>{item.offering_name ?? item.description}</Text>
          <Text>{statusLabel(item.status)}</Text>
          <Text style={s.muted}>{new Date(item.scheduled_at).toLocaleString('es-PE')}</Text>
        </Pressable>
      )} />
  );
}
