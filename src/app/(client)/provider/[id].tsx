import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, Text, View } from 'react-native';
import { Button, colors, s } from '@/components/ui';
import { errorMessage, providerReviews } from '@/lib/requests';
import { supabase } from '@/lib/supabase';

type Data = {
  p: { display_name: string; bio: string | null; photo_url: string | null };
  services: { category_id: number; price_from: number; description: string | null }[];
  districts: string[];
  rating: { avg_rating: number | null; review_count: number | null } | null;
  reviews: { rating: number; comment: string | null; created_at: string }[];
};

export default function ProviderDetail() {
  const { id, category, district } = useLocalSearchParams<{ id: string; category?: string; district?: string }>();
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);

  useEffect(() => {
    (async () => {
      const [p, sv, pd, ds, r, rv] = await Promise.all([
        supabase.from('providers').select('display_name, bio, photo_url').eq('profile_id', id).maybeSingle(),
        supabase.from('provider_services').select('category_id, price_from, description').eq('provider_id', id),
        supabase.from('provider_districts').select('district_id').eq('provider_id', id),
        supabase.from('districts').select('id, name'),
        supabase.from('provider_ratings').select('avg_rating, review_count').eq('provider_id', id).maybeSingle(),
        providerReviews(id).catch(() => []),
      ]);
      const e = p.error ?? sv.error ?? pd.error ?? ds.error ?? r.error;
      if (e || !p.data) {
        Alert.alert('Error', e ? errorMessage(e) : 'Proveedor no disponible');
        return router.back();
      }
      const ids = new Set((pd.data ?? []).map((x) => x.district_id));
      setD({ p: p.data, services: sv.data ?? [], rating: r.data, reviews: rv ?? [],
        districts: (ds.data ?? []).filter((x) => ids.has(x.id)).map((x) => x.name) });
    })();
  }, [id]);

  const [cats, setCats] = useState<Record<number, string>>({});
  useEffect(() => {
    supabase.from('categories').select('id, name').then(({ data }) => setCats(Object.fromEntries((data ?? []).map((c) => [c.id, c.name]))));
  }, []);

  if (!d) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;
  const n = d.rating?.review_count ?? 0;
  return (
    <ScrollView contentContainerStyle={[s.screen, { justifyContent: 'flex-start' }]}>
      {d.p.photo_url && <Image source={{ uri: d.p.photo_url }} style={{ width: 96, height: 96, borderRadius: 48 }} />}
      <Text style={s.title}>{d.p.display_name}</Text>
      <Text style={s.muted}>{n > 0 ? `★ ${Number(d.rating!.avg_rating).toFixed(1)} (${n} reseñas)` : 'Sin reseñas aún'}</Text>
      {!!d.p.bio && <Text>{d.p.bio}</Text>}
      <Text style={s.label}>Servicios</Text>
      {d.services.map((x) => (
        <Text key={x.category_id}>{cats[x.category_id] ?? 'Servicio'} · Desde S/ {x.price_from}{x.description ? ` — ${x.description}` : ''}</Text>
      ))}
      <Text style={s.label}>Distritos</Text>
      <Text>{d.districts.join(', ')}</Text>
      <Text style={s.label}>Reseñas</Text>
      {d.reviews.length === 0 && <Text style={s.muted}>Sin reseñas aún</Text>}
      {d.reviews.map((x, i) => (
        <View key={i} style={{ gap: 2 }}>
          <Text style={{ color: colors.ink }}>{'★'.repeat(x.rating)}<Text style={{ color: colors.border }}>{'★'.repeat(5 - x.rating)}</Text></Text>
          {!!x.comment && <Text>{x.comment}</Text>}
          <Text style={s.muted}>{new Date(x.created_at).toLocaleDateString('es-PE')}</Text>
        </View>
      ))}
      <Button title="Solicitar servicio" disabled={!category || !district}
        onPress={() => router.push({ pathname: '/(client)/request/new', params: { provider: id, category, district } })} />
    </ScrollView>
  );
}
