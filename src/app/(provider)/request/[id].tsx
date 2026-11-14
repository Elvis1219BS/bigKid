import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, ScrollView, Text, View } from 'react-native';
import { Button, Field, colors, s } from '@/components/ui';
import { amountError, parseAmount } from '@/lib/inbox';
import { errorMessage, getRequestContact, setFinalPrice, statusLabel, transitionRequest, type RequestStatus } from '@/lib/requests';
import { supabase } from '@/lib/supabase';
import { whatsappUrl } from '@/lib/whatsapp';

type Req = { id: string; description: string; scheduled_at: string; status: RequestStatus; photo_urls: string[]; final_price: number | null };
type Contact = { client_name: string; client_phone: string; provider_phone: string; address: string };

export default function RequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [req, setReq] = useState<Req | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [contact, setContact] = useState<Contact | null>(null);
  const [amount, setAmount] = useState('');
  const [amountErr, setAmountErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('service_requests')
      .select('id, description, scheduled_at, status, photo_urls, final_price').eq('id', id).maybeSingle();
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
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Runs an action; on any error shows the message, then always refetches (request may have changed).
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e: any) {
      Alert.alert('Error', errorMessage(e));
    } finally {
      await load();
      setBusy(false);
    }
  };

  const withAmount = (fn: (n: number) => Promise<unknown>) => {
    const n = parseAmount(amount);
    const bad = amountError(amount);
    setAmountErr(bad ?? '');
    if (n === null) return;
    run(() => fn(n));
  };

  if (!req) return <ActivityIndicator color={colors.ink} style={{ flex: 1 }} />;
  const st = req.status;
  const amountField = <Field label="Monto cobrado (S/)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" error={amountErr} />;

  return (
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={[s.screen, { justifyContent: 'flex-start' }]}>
      <Text style={s.title}>{statusLabel(st)}</Text>
      <Text>{req.description}</Text>
      <Text style={s.muted}>{new Date(req.scheduled_at).toLocaleString('es-PE')}</Text>
      {photos.map((u) => <Image key={u} source={{ uri: u }} style={{ width: '100%', height: 200, borderRadius: 8 }} />)}

      {st === 'pendiente' && (
        <View style={{ gap: 8 }}>
          <Button title="Aceptar" disabled={busy} onPress={() => run(() => transitionRequest(req.id, 'aceptada'))} />
          <Button title="Rechazar" secondary disabled={busy} onPress={() => run(() => transitionRequest(req.id, 'rechazada'))} />
        </View>
      )}

      {contact && (
        <View style={{ gap: 4 }}>
          <Text style={s.label}>Contacto</Text>
          <Text>{contact.client_name}</Text>
          <Text>{contact.client_phone}</Text>
          <Text>{contact.address}</Text>
          <Button title="Abrir WhatsApp" secondary
            onPress={() => Linking.openURL(whatsappUrl(contact.client_phone, 'Hola, te escribo por tu solicitud en la app.')).catch(() => Alert.alert('Error', 'No se pudo abrir WhatsApp'))} />
        </View>
      )}

      {st === 'aceptada' && (
        <View style={{ gap: 8 }}>
          {amountField}
          <Button title="Marcar completado" disabled={busy} onPress={() => withAmount((n) => transitionRequest(req.id, 'completada', n))} />
        </View>
      )}

      {st === 'completada' && req.final_price == null && (
        <View style={{ gap: 8 }}>
          {amountField}
          <Button title="Registrar monto" disabled={busy} onPress={() => withAmount((n) => setFinalPrice(req.id, n))} />
        </View>
      )}
      {st === 'completada' && req.final_price != null && <Text>Monto: S/ {req.final_price}</Text>}
    </ScrollView>
  );
}
