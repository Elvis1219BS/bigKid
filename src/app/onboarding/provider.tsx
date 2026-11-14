import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, ScrollView, Text } from 'react-native';
import { Consent } from '@/components/Consent';
import { Button, Field, s } from '@/components/ui';
import { insertProfile } from '@/lib/onboarding';
import { errorMessage } from '@/lib/requests';
import { useAuth } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { isValidDni, isValidRuc, normalizePeruPhone } from '@/lib/validators';

export default function ProviderOnboarding() {
  const { refresh } = useAuth();
  const [type, setType] = useState<'independiente' | 'empresa'>('independiente');
  const [name, setName] = useState('');
  const [display, setDisplay] = useState('');
  const [phone, setPhone] = useState('');
  const [doc, setDoc] = useState('');
  const [bio, setBio] = useState('');
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [consent, setConsent] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const emp = type === 'empresa';

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1] });
    if (!r.canceled) setPhoto(r.assets[0]);
  };

  const submit = async () => {
    const normalized = normalizePeruPhone(phone);
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Ingresa tu nombre completo';
    if (!display.trim()) e.display = emp ? 'Ingresa la razón social' : 'Ingresa tu nombre público';
    if (!normalized) e.phone = 'Ingresa un celular válido (9 dígitos)';
    if (emp ? !isValidRuc(doc) : !isValidDni(doc))
      e.doc = emp ? 'El RUC debe tener 11 dígitos y empezar con 10 o 20' : 'El DNI debe tener 8 dígitos';
    if (!consent) e.consent = 'Debes aceptar la política de privacidad';
    setErrs(e);
    if (Object.keys(e).length || !normalized) return;
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error('Sesión no válida');
      const uid = u.user.id;
      let photo_url: string | undefined;
      if (photo) {
        const path = `${uid}/${Date.now()}.jpg`;
        const body = await (await fetch(photo.uri)).arrayBuffer();
        const { error } = await supabase.storage.from('avatars').upload(path, body, { contentType: photo.mimeType ?? 'image/jpeg' });
        if (error) throw error;
        photo_url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
      }
      await insertProfile('proveedor', name.trim(), normalized); // tolerates an existing profile
      const { error } = await supabase.from('providers').insert({
        profile_id: uid, type, display_name: display.trim(), document_number: doc, bio: bio.trim() || null, photo_url,
      });
      if (error) throw error;
      await refresh();
    } catch (x) {
      setErrs({ form: errorMessage(x as Error) });
    }
    setBusy(false);
  };

  return (
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>Registro de proveedor</Text>
      <Button title="Independiente" onPress={() => setType('independiente')} secondary={emp} />
      <Button title="Empresa" onPress={() => setType('empresa')} secondary={!emp} />
      <Field label="Nombre completo" value={name} onChangeText={setName} autoCapitalize="words" error={errs.name} />
      <Field label={emp ? 'Razón social' : 'Nombre público'} value={display} onChangeText={setDisplay} autoCapitalize="words" error={errs.display} />
      <Field label="Celular" value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={errs.phone} />
      <Field label={emp ? 'RUC' : 'DNI'} value={doc} onChangeText={setDoc} keyboardType="number-pad" error={errs.doc} />
      <Field label="Descripción (opcional)" value={bio} onChangeText={setBio} multiline autoCapitalize="sentences" />
      {photo && <Image source={{ uri: photo.uri }} style={{ width: 96, height: 96, borderRadius: 48 }} />}
      <Button title={photo ? 'Cambiar foto' : 'Agregar foto'} onPress={pick} secondary />
      <Consent value={consent} onChange={setConsent} error={errs.consent} />
      {!!errs.form && <Text style={s.err}>{errs.form}</Text>}
      <Button title="Continuar" onPress={submit} disabled={busy} />
    </ScrollView>
  );
}
