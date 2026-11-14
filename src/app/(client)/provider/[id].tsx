import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { colors, s } from '@/components/ui';
import { errorMessage, providerReviews } from '@/lib/requests';
import { supabase } from '@/lib/supabase';

type Offering = { id: number; name: string; price: number; description: string | null };
type Data = {
  p: { display_name: string; bio: string | null; photo_url: string | null };
  offerings: Offering[];
  rating: { avg_rating: number | null; review_count: number | null } | null;
  reviews: { rating: number; comment: string | null; created_at: string }[];
};

export default function ProviderDetail() {
  const { id, category, description, photos } = useLocalSearchParams<{ id: string; category: string; district?: string; description?: string; photos?: string }>();
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);

  useEffect(() => {
    (async () => {
      const [p, o, r, rv] = await Promise.all([
        supabase.from('providers').select('display_name, bio, photo_url').eq('profile_id', id).maybeSingle(),
        supabase.from('provider_offerings').select('id, name, price, description')
          .eq('provider_id', id).eq('category_id', Number(category)).eq('active', true).order('price'),
        supabase.from('provider_ratings').select('avg_rating, review_count').eq('provider_id', id).maybeSingle(),
        providerReviews(id).catch(() => []),
      ]);
      const e = p.error ?? o.error ?? r.error;
      if (e || !p.data) {
        Alert.alert('Error', e ? errorMessage(e) : 'Proveedor no disponible');
        return router.back();
      }
      setD({ p: p.data, offerings: o.data ?? [], rating: r.data, reviews: rv ?? [] });
    })();
  }, [id, category]);

  if (!d) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;
  const n = d.rating?.review_count ?? 0;
  return (
    <ScrollView contentContainerStyle={[s.screen, { justifyContent: 'flex-start' }]}>
      {d.p.photo_url && <Image source={{ uri: d.p.photo_url }} style={{ width: 96, height: 96, borderRadius: 48 }} />}
      <Text style={s.title}>{d.p.display_name}</Text>
      <Text style={s.muted}>{n > 0 ? `★ ${Number(d.rating!.avg_rating).toFixed(1)} (${n} reseñas)` : 'Sin reseñas aún'}</Text>
      {!!d.p.bio && <Text>{d.p.bio}</Text>}
      <Text style={s.label}>Servicios</Text>
      {d.offerings.length === 0 && <Text style={s.muted}>Este proveedor no tiene servicios disponibles</Text>}
      {d.offerings.map((o) => (
        <Pressable key={o.id} accessibilityRole="button" style={[s.card, { gap: 2 }]}
          onPress={() => router.push({ pathname: '/(client)/request/new', params: { offering: String(o.id), description, photos } })}>
          <Text style={s.label}>{o.name} · S/ {o.price}</Text>
          {!!o.description && <Text style={s.muted}>{o.description}</Text>}
        </Pressable>
      ))}
      <Text style={s.label}>Reseñas</Text>
      {d.reviews.length === 0 && <Text style={s.muted}>Sin reseñas aún</Text>}
      {d.reviews.map((x, i) => (
        <View key={i} style={{ gap: 2 }}>
          <Text style={{ color: colors.ink }}>{'★'.repeat(x.rating)}<Text style={{ color: colors.border }}>{'★'.repeat(5 - x.rating)}</Text></Text>
          {!!x.comment && <Text>{x.comment}</Text>}
          <Text style={s.muted}>{new Date(x.created_at).toLocaleDateString('es-PE')}</Text>
        </View>
      ))}
    </ScrollView>
  );
}
