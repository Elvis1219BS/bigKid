import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Modal, ScrollView, Text, View } from 'react-native';
import { Timeline } from '@/components/Timeline';
import { Button, Field, colors, s } from '@/components/ui';
import { amountError } from '@/lib/inbox';
import {
  advanceRequest, completeRequest, errorMessage, getMyProviderContact, getRequestContact, proposeVisit, providerNext,
  rejectRequest, sendQuote, statusLabel, type RequestStatus,
} from '@/lib/requests';
import { supabase } from '@/lib/supabase';
import { timelineSteps } from '@/lib/timeline';
import { whatsappUrl } from '@/lib/whatsapp';

const COLS = 'id, description, scheduled_at, status, photo_urls, offering_name, offering_price, visit_fee, quoted_price, final_price, outcome, visit_scheduled_at, visit_on_way_at, visited_at, confirmed_at, on_way_at, started_at, completed_at';
type Quote = { price: number; note: string | null; after_visit: boolean; status: string };
const MAX_QUOTES = 2;

export default function ProviderRequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [req, setReq] = useState<Awaited<ReturnType<typeof fetchReq>>>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [contact, setContact] = useState<{ phone: string | null; address: string | null }>({ phone: null, address: null });
  const [myFee, setMyFee] = useState<number | null>(null);
  const [modal, setModal] = useState<'quote' | 'visit' | null>(null);
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [fee, setFee] = useState('');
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
      const q = await supabase.from('quotes').select('price, note, after_visit, status').eq('request_id', id).order('created_at');
      if (q.error) throw q.error;
      setQuotes(q.data ?? []);
      const mine = (await getMyProviderContact())?.[0];
      setMyFee(mine?.visit_fee ?? null);
      const contactable = ['visita_agendada', 'visita_en_camino', 'visita_realizada', 'confirmada', 'en_camino', 'en_curso'].includes(data.status);
      const c = contactable ? (await getRequestContact(id))?.[0] : null;
      setContact({ phone: c?.client_phone ?? null, address: c?.address ?? null });
    } catch (e: any) { Alert.alert('Error', errorMessage(e)); }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Runs an action once at a time; on any error shows the message, then always refetches.
  const run = async (fn: () => Promise<unknown>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try { await fn(); setModal(null); } catch (e: any) { Alert.alert('Error', errorMessage(e)); } finally { await load(); inFlight.current = false; setBusy(false); }
  };

  if (!req) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;
  const st: RequestStatus = req.status;
  const last = quotes[quotes.length - 1];
  const canQuote = !last || (last.status === 'rechazada' && quotes.length < MAX_QUOTES);
  const next = providerNext(st);
  const working = !!next || st === 'completada';
  const openQuote = () => { setPrice(String(last ? '' : req.offering_price ?? '')); setNote(''); setModal('quote'); };
  const openVisit = () => { setFee(myFee != null ? String(myFee) : ''); setModal('visit'); };
  const feeErr = fee && (amountError(fee) ?? (Number(fee.replace(',', '.')) > 1000 ? 'El máximo es S/ 1000' : null));
  const priceErr = price ? amountError(price) : null;
  const confirmReject = () => Alert.alert('Rechazar solicitud', '¿Seguro que quieres rechazarla?', [
    { text: 'Volver', style: 'cancel' }, { text: 'Rechazar', style: 'destructive', onPress: () => run(() => rejectRequest(req.id)) },
  ]);
  const press = () => {
    if (!next) return;
    if (next.action === 'quote') return openQuote();
    if (next.action === 'advance') return run(() => advanceRequest(req.id, next.to!));
    Alert.alert('Terminar trabajo', `Monto final S/ ${req.quoted_price}`, [
      { text: 'Volver', style: 'cancel' }, { text: 'Confirmar', onPress: () => run(() => completeRequest(req.id)) },
    ]);
  };

  return (
    <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={[s.screen, { justifyContent: 'flex-start' }]}>
      <Text style={s.title}>{statusLabel(st)}</Text>
      {!!req.offering_name && <Text style={s.label}>{req.offering_name}{req.offering_price != null ? ` · S/ ${req.offering_price}` : ''}</Text>}
      <Text>{req.description}</Text>
      <Text style={s.muted}>{new Date(req.scheduled_at).toLocaleString('es-PE')}</Text>
      {!!contact.address && <Text>{contact.address}</Text>}
      {photos.map((u) => <Image key={u} source={{ uri: u }} style={{ width: '100%', height: 200, borderRadius: 8 }} />)}
      {req.final_price != null && <Text style={s.label}>Total: S/ {req.final_price}</Text>}

      {(st === 'visita_propuesta' || st === 'cotizada') && (
        <View style={[s.card, { gap: 4 }]}>
          <Text style={s.label}>Esperando respuesta del cliente</Text>
          {st === 'visita_propuesta' && <Text>Visita técnica propuesta: S/ {req.visit_fee}</Text>}
          {st === 'cotizada' && last && <><Text>Cotización: S/ {last.price}</Text>{!!last.note && <Text style={s.muted}>{last.note}</Text>}</>}
        </View>
      )}

      {last?.status === 'rechazada' && ['pendiente', 'visita_realizada'].includes(st) && (
        <Text style={s.muted}>El cliente rechazó tu cotización de S/ {last.price}.{canQuote ? ' Puedes enviar una más.' : ''}</Text>
      )}

      {st === 'pendiente' && (
        <View style={{ gap: 8 }}>
          {canQuote && <Button title="Cotizar" disabled={busy} onPress={openQuote} />}
          <Button title="Proponer visita" secondary disabled={busy} onPress={openVisit} />
          <Button title="Rechazar" secondary disabled={busy} onPress={confirmReject} />
        </View>
      )}

      {working && <Timeline steps={timelineSteps(req)} />}
      {next && (next.action !== 'quote' || canQuote) && <Button title={next.label} disabled={busy} onPress={press} />}
      {st === 'visita_realizada' && !canQuote && <Text style={s.muted}>Ya enviaste el máximo de cotizaciones.</Text>}

      {!!contact.phone && (
        <Button title="WhatsApp del cliente" secondary
          onPress={() => Linking.openURL(whatsappUrl(contact.phone!, `Hola, te escribo de Bigkid por la solicitud #${req.id.slice(0, 8)}`)).catch(() => Alert.alert('Error', 'No se pudo abrir WhatsApp'))} />
      )}

      <Modal visible={modal !== null} transparent animationType="slide" onRequestClose={() => setModal(null)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' }}>
          <View style={{ backgroundColor: colors.paper, padding: 20, gap: 12, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
            {modal === 'quote' ? (<>
              <Text style={s.title}>Cotizar</Text>
              <Field label="Precio (S/)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" error={priceErr ?? undefined} />
              <Field label="Nota (opcional)" value={note} onChangeText={(t) => setNote(t.slice(0, 200))} multiline autoCapitalize="sentences" />
              <Button title="Enviar cotización" disabled={busy || !price || !!priceErr}
                onPress={() => run(() => sendQuote(req.id, Number(price.trim().replace(',', '.')), note.trim()))} />
            </>) : (<>
              <Text style={s.title}>Proponer visita</Text>
              <Field label="Costo de la visita (S/)" value={fee} onChangeText={setFee} keyboardType="decimal-pad" error={feeErr || undefined} />
              <Button title="Proponer visita" disabled={busy || !!feeErr}
                onPress={() => run(() => proposeVisit(req.id, fee ? Number(fee.trim().replace(',', '.')) : undefined))} />
            </>)}
            <Button title="Cancelar" secondary onPress={() => setModal(null)} />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
