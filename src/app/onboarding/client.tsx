import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { Consent } from '@/components/Consent';
import { Button, Field, s } from '@/components/ui';
import { insertProfile } from '@/lib/onboarding';
import { errorMessage } from '@/lib/requests';
import { useAuth } from '@/lib/session';
import { normalizePeruPhone } from '@/lib/validators';

export default function ClientOnboarding() {
  const { refresh } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const normalized = normalizePeruPhone(phone);
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Ingresa tu nombre completo';
    if (!normalized) e.phone = 'Ingresa un celular válido (9 dígitos)';
    if (!consent) e.consent = 'Debes aceptar la política de privacidad';
    setErrs(e);
    if (Object.keys(e).length || !normalized) return;
    setBusy(true);
    try {
      await insertProfile('cliente', name.trim(), normalized);
      await refresh();
    } catch (x) {
      setErrs({ form: errorMessage(x as Error) });
    }
    setBusy(false);
  };

  return (
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>Tus datos</Text>
      <Field label="Nombre completo" value={name} onChangeText={setName} autoCapitalize="words" error={errs.name} />
      <Field label="Celular" value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={errs.phone} />
      <Consent value={consent} onChange={setConsent} error={errs.consent} />
      {!!errs.form && <Text style={s.err}>{errs.form}</Text>}
      <Button title="Continuar" onPress={submit} disabled={busy} />
    </ScrollView>
  );
}
