import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Field, colors, s } from '@/components/ui';
import { createReview, errorMessage, getRequestContact, statusLabel, transitionRequest, type RequestStatus } from '@/lib/requests';
import { validRating } from '@/lib/schedule';
import { supabase } from '@/lib/supabase';
import { whatsappUrl } from '@/lib/whatsapp';

type Req = { id: string; description: string; scheduled_at: string; status: RequestStatus; photo_urls: string[]; final_price: number | null; category_id: number; district_id: number };
type Contact = { provider_phone: string; address: string };

export default function ClientRequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [req, setReq] = useState<Req | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [contact, setContact] = useState<Contact | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('service_requests')
      .select('id, description, scheduled_at, status, photo_urls, final_price, category_id, district_id').eq('id', id).maybeSingle();
    if (error) return Alert.alert('Error', errorMessage(error));
    setReq(data);
    if (!data) return;
    if (data.photo_urls.length) {
      const r = await supabase.storage.from('request-photos').createSignedUrls(data.photo_urls, 3600);
      setPhotos((r.data ?? []).flatMap((x) => (x.signedUrl ? [x.signedUrl] : [])));
    }
    if (data.status === 'aceptada' || data.status === 'completada') {
      try { setContact((await getRequestContact(id))?.[0] ?? null); } catch (e: any) { setContact(null); Alert.alert('Error', errorMessage(e)); }
    } else setContact(null);
    if (data.status === 'completada') {
      const r = await supabase.from('reviews').select('request_id').eq('request_id', id).maybeSingle();
      setReviewed(!!r.data);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Runs an action; on any error shows the message, then always refetches.
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e: any) { Alert.alert('Error', errorMessage(e)); } finally { await load(); setBusy(false); }
  };

  if (!req) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;
  const st = req.status;
  const other = () => router.push({ pathname: '/(client)/providers', params: { category: String(req.category_id), district: String(req.district_id) } });

  return (
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={[s.screen, { justifyContent: 'flex-start' }]}>
      <Text style={s.title}>{statusLabel(st)}</Text>
      <Text>{req.description}</Text>
      <Text style={s.muted}>{new Date(req.scheduled_at).toLocaleString('es-PE')}</Text>
      {photos.map((u) => <Image key={u} source={{ uri: u }} style={{ width: '100%', height: 200, borderRadius: 8 }} />)}

      {(st === 'pendiente' || st === 'aceptada') && (
        <Button title="Cancelar" secondary disabled={busy} onPress={() => run(() => transitionRequest(req.id, 'cancelada'))} />
      )}

      {st === 'aceptada' && contact && (
        <View style={{ gap: 8 }}>
          <Text style={s.label}>Contacto del proveedor</Text>
          <Text>{contact.provider_phone}</Text>
          <Button title="Abrir WhatsApp" secondary
            onPress={() => Linking.openURL(whatsappUrl(contact.provider_phone, 'Hola, te escribo por mi solicitud en la app.')).catch(() => Alert.alert('Error', 'No se pudo abrir WhatsApp'))} />
          <Button title="Marcar como completado" disabled={busy} onPress={() => run(() => transitionRequest(req.id, 'completada'))} />
        </View>
      )}

      {(st === 'rechazada' || st === 'expirada') && <Button title="Elegir otro proveedor" onPress={other} />}

      {st === 'completada' && !reviewed && (
        <View style={{ gap: 8 }}>
          <Text style={s.label}>Califica el servicio</Text>
          <View style={s.row}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} accessibilityLabel={`${n} estrellas`} onPress={() => setRating(n)}>
                <Text style={{ fontSize: 32, color: n <= rating ? colors.ink : colors.border }}>★</Text>
              </Pressable>
            ))}
          </View>
          <Field label="Comentario (opcional)" value={comment} onChangeText={setComment} multiline autoCapitalize="sentences" />
          <Button title="Enviar reseña" disabled={busy || !validRating(rating)}
            onPress={() => run(() => createReview(req.id, rating, comment.trim()))} />
        </View>
      )}
      {st === 'completada' && reviewed && <Text>Gracias por tu reseña</Text>}
    </ScrollView>
  );
}
