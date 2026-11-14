import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text } from 'react-native';
import { colors, s } from '@/components/ui';
import { errorMessage, statusLabel, type RequestStatus } from '@/lib/requests';
import { useAuth } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type Row = { id: string; status: RequestStatus; offering_name: string | null; description: string; scheduled_at: string };

// Provider's own requests in the given statuses. Explicit columns: never select('*').
export function ProviderList({ statuses, empty, banner }: { statuses: RequestStatus[]; empty: string; banner?: boolean }) {
  const router = useRouter();
  const uid = useAuth().session!.user.id;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [pstatus, setPstatus] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [r, p] = await Promise.all([
      supabase.from('service_requests').select('id, status, offering_name, description, scheduled_at').in('status', statuses).order('created_at', { ascending: false }),
      banner ? supabase.from('providers').select('status').eq('profile_id', uid).maybeSingle() : Promise.resolve({ data: null, error: null }),
    ]);
    const e = r.error ?? p.error;
    setErr(e ? errorMessage(e) : '');
    if (r.data) setRows(r.data);
    if (p.data) setPstatus(p.data.status);
  }, [statuses, banner, uid]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!rows && !err) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;
  const msg = pstatus === 'pendiente' ? 'Tu perfil está en revisión' : pstatus === 'bloqueado' ? 'Tu cuenta está suspendida' : '';
  return (
    <FlatList data={rows ?? []} keyExtractor={(r) => r.id} contentContainerStyle={{ padding: 20, gap: 8 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      ListHeaderComponent={<>
        {!!msg && <Text style={{ backgroundColor: colors.warnBg, padding: 12, borderRadius: 8, marginBottom: 8 }}>{msg}</Text>}
        {!!err && <Text style={s.err}>{err}</Text>}
      </>}
      ListEmptyComponent={err ? undefined : <Text style={s.muted}>{empty}</Text>}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" style={[s.card, { gap: 2 }]}
          onPress={() => router.push({ pathname: '/(provider)/request/[id]', params: { id: item.id } })}>
          <Text style={s.label}>{item.offering_name ?? item.description}</Text>
          <Text numberOfLines={2}>{item.description}</Text>
          <Text style={s.muted}>{new Date(item.scheduled_at).toLocaleString('es-PE')} · {statusLabel(item.status)}</Text>
        </Pressable>
      )} />
  );
}
