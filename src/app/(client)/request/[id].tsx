import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { Timeline } from '@/components/Timeline';
import { Button, Field, colors, s } from '@/components/ui';
import {
  cancelRequest, clientActions, createReview, errorMessage, getRequestContact, reportProblem, respondQuote, respondVisit,
  statusLabel, type RequestStatus,
} from '@/lib/requests';
import { validRating } from '@/lib/schedule';
import { supabase } from '@/lib/supabase';
import { timelineSteps } from '@/lib/timeline';
import { whatsappUrl } from '@/lib/whatsapp';

const COLS = 'id, description, scheduled_at, status, photo_urls, category_id, district_id, offering_name, offering_price, visit_fee, quoted_price, final_price, outcome, flagged, visit_scheduled_at, visit_on_way_at, visited_at, confirmed_at, on_way_at, started_at, completed_at';
type Quote = { price: number; note: string | null; after_visit: boolean; count: number };

export default function ClientRequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [req, setReq] = useState<Awaited<ReturnType<typeof fetchReq>>>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  async function fetchReq() {
    const r = await supabase.from('service_requests').select(COLS).eq('id', id).maybeSingle();
    if (r.error) throw r.error;
    return r.data;
  }

  const load = useCallback(async () => {
    try {
      const data = await fetchReq();
      setReq(data);
      if (!data) return;
      if (data.photo_urls.length) {
        const r = await supabase.storage.from('request-photos').createSignedUrls(data.photo_urls, 3600);
        setPhotos((r.data ?? []).flatMap((x) => (x.signedUrl ? [x.signedUrl] : [])));
      }
      const q = await supabase.from('quotes').select('price, note, after_visit').eq('request_id', id).eq('status', 'vigente').maybeSingle();
      const n = await supabase.from('quotes').select('id').eq('request_id', id);
      setQuote(q.data ? { ...q.data, count: n.data?.length ?? 1 } : null);
      setPhone((await getRequestContact(id))?.[0]?.provider_phone ?? null);
      if (data.status === 'completada') {
        const r = await supabase.from('reviews').select('request_id').eq('request_id', id).maybeSingle();
        setReviewed(!!r.data);
      }
    } catch (e: any) { Alert.alert('Error', errorMessage(e)); }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Runs an action once at a time; on any error shows the message, then always refetches.
  const run = async (fn: () => Promise<unknown>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try { await fn(); } catch (e: any) { Alert.alert('Error', errorMessage(e)); } finally { await load(); inFlight.current = false; setBusy(false); }
  };
  const confirm = (title: string, msg: string, fn: () => Promise<unknown>) =>
    Alert.alert(title, msg, [{ text: 'Volver', style: 'cancel' }, { text: 'Confirmar', style: 'destructive', onPress: () => run(fn) }]);

  if (!req) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;
  const st: RequestStatus = req.status;
  const actions = clientActions(st, req.visited_at !== null, req.started_at);
  const has = (a: (typeof actions)[number]) => actions.includes(a);
  const fee = req.visit_fee;
  const steps = timelineSteps(req);
  const showTimeline = !['rechazada', 'cancelada', 'expirada'].includes(st) && steps.some((x) => x.at);
  const other = async () => {
    const a = await supabase.from('client_addresses').select('district_id').eq('is_default', true).maybeSingle();
    if (a.error || !a.data) return router.push('/(client)/addresses');
    router.push({ pathname: '/(client)/providers', params: {
      category: String(req.category_id), district: String(a.data.district_id), description: req.description, photos: JSON.stringify(req.photo_urls),
    } });
  };

  return (
    <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={[s.screen, { justifyContent: 'flex-start' }]}>
      <Text style={s.title}>{statusLabel(st)}</Text>
      {!!req.offering_name && <Text style={s.label}>{req.offering_name}{req.offering_price != null ? ` · S/ ${req.offering_price}` : ''}</Text>}
      <Text>{req.description}</Text>
      <Text style={s.muted}>{new Date(req.scheduled_at).toLocaleString('es-PE')}</Text>
      {photos.map((u) => <Image key={u} source={{ uri: u }} style={{ width: '100%', height: 200, borderRadius: 8 }} />)}
      {req.final_price != null && <Text style={s.label}>Total: S/ {req.final_price}</Text>}

      {st === 'visita_propuesta' && (
        <View style={[s.card, { gap: 8 }]}>
          <Text style={s.label}>Visita técnica S/ {fee}</Text>
          <Text style={s.muted}>El proveedor propone una visita para evaluar el trabajo y cotizar.</Text>
          <Button title="Aceptar visita" disabled={busy} onPress={() => run(() => respondVisit(req.id, true))} />
          <Button title="Rechazar" secondary disabled={busy} onPress={() => run(() => respondVisit(req.id, false))} />
        </View>
      )}

      {st === 'cotizada' && quote && (
        <View style={[s.card, { gap: 8 }]}>
          <Text style={s.label}>Cotización S/ {quote.price}</Text>
          {!!quote.note && <Text>{quote.note}</Text>}
          {quote.after_visit && fee != null && <Text style={s.muted}>Incluye el costo de la visita de S/ {fee}</Text>}
          <Button title="Aceptar cotización" disabled={busy} onPress={() => run(() => respondQuote(req.id, true))} />
          <Button title="Rechazar" secondary disabled={busy} onPress={() => quote.after_visit
            ? confirm('Rechazar cotización', quote.count >= 2
              ? `Si rechazas, se cerrará el servicio y se cobrará la visita de S/ ${fee}`
              : 'El proveedor podrá enviarte una nueva cotización.', () => respondQuote(req.id, false))
            : run(() => respondQuote(req.id, false))} />
        </View>
      )}

      {showTimeline && <Timeline steps={steps} />}

      {phone && (
        <Button title="Abrir WhatsApp" secondary
          onPress={() => Linking.openURL(whatsappUrl(phone, `Hola, vengo de Bigkid por la solicitud #${req.id.slice(0, 8)}`)).catch(() => Alert.alert('Error', 'No se pudo abrir WhatsApp'))} />
      )}

      {(has('cancelar') || has('cancelar_paga_visita')) && (
        <Button title="Cancelar solicitud" secondary disabled={busy}
          onPress={() => confirm('Cancelar solicitud',
            has('cancelar_paga_visita') ? `Se cobrará la visita de S/ ${fee}` : '¿Seguro que quieres cancelar?', () => cancelRequest(req.id))} />
      )}
      {has('reportar') && (
        <Button title="Reportar problema" secondary disabled={busy}
          onPress={() => confirm('Reportar problema', 'Revisaremos tu caso.', () => reportProblem(req.id))} />
      )}

      {(st === 'rechazada' || st === 'expirada' || st === 'cancelada') && <Button title="Elegir otro proveedor" onPress={other} />}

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
