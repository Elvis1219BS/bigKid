import { Link, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SectionList, Text, View } from 'react-native';
import { s } from '@/components/ui';
import { useAuth } from '@/lib/session';
import { groupRequests } from '@/lib/inbox';
import { errorMessage, statusLabel, type RequestStatus } from '@/lib/requests';
import { supabase } from '@/lib/supabase';

type Row = { id: string; description: string; scheduled_at: string; status: RequestStatus };
type PStatus = 'pendiente' | 'aprobado' | 'bloqueado';

export default function ProviderHome() {
  const router = useRouter();
  const uid = useAuth().session!.user.id;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [status, setStatus] = useState<PStatus | null>(null);
  const [err, setErr] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [r, p] = await Promise.all([
      supabase.from('service_requests').select('id, description, scheduled_at, status').order('created_at', { ascending: false }),
      supabase.from('providers').select('status').eq('profile_id', uid).maybeSingle(),
    ]);
    const e = r.error ?? p.error;
    setErr(e ? errorMessage(e) : '');
    if (r.data) setRows(r.data);
    if (p.data) setStatus(p.data.status);
  }, [uid]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (!rows && !err) return <ActivityIndicator style={{ flex: 1 }} />;
  const banner = status === 'pendiente' ? 'Tu perfil está en revisión' : status === 'bloqueado' ? 'Tu cuenta está suspendida' : '';

  return (
    <SectionList
      sections={groupRequests(rows ?? [])}
      keyExtractor={(r) => r.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      contentContainerStyle={{ padding: 20, gap: 8 }}
      ListHeaderComponent={
        <View style={{ gap: 8, marginBottom: 8 }}>
          {!!banner && <Text style={{ backgroundColor: '#FFF3CD', padding: 12, borderRadius: 8 }}>{banner}</Text>}
          {!!err && <Text style={s.err}>{err}</Text>}
          <View style={s.row}>
            <Link href="/(provider)/profile">Mi perfil</Link>
            <Link href="/settings">Ajustes</Link>
          </View>
        </View>
      }
      ListEmptyComponent={<Text>Aún no tienes solicitudes.</Text>}
      renderSectionHeader={({ section }) => <Text style={[s.label, { marginTop: 8 }]}>{section.title}</Text>}
      renderItem={({ item }) => (
        <Pressable onPress={() => router.push({ pathname: '/(provider)/request/[id]', params: { id: item.id } })}
          style={{ borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, gap: 4 }}>
          <Text numberOfLines={2}>{item.description}</Text>
          <Text style={{ color: '#666' }}>{new Date(item.scheduled_at).toLocaleString('es-PE')} · {statusLabel(item.status)}</Text>
        </Pressable>
      )}
    />
  );
}
