import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { BgCircles, Button, Field, colors, s } from '@/components/ui';
import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setMsg('');
    try {
      setMsg((await fn()) ?? '');
    } catch (e) {
      setMsg((e as Error).message || 'No se pudo completar la acción');
    }
    setBusy(false);
  };

  const submit = (mode: 'in' | 'up') => run(async () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) return 'Ingresa un correo válido';
    if (password.length < 6) return 'La contraseña debe tener al menos 6 caracteres';
    const creds = { email: email.trim(), password };
    const { data, error } = mode === 'in' ? await supabase.auth.signInWithPassword(creds) : await supabase.auth.signUp(creds);
    if (error) return error.message;
    if (!data.session) return 'Revisa tu correo para confirmar tu cuenta';
  });

  const google = () => run(async () => {
    const redirectTo = Linking.createURL('/');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google', options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error || !data.url) return error?.message ?? 'No se pudo iniciar con Google';
    const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (res.type !== 'success') return;
    const code = new URL(res.url).searchParams.get('code');
    if (!code) return 'No se pudo iniciar con Google';
    const { error: e } = await supabase.auth.exchangeCodeForSession(code);
    return e?.message;
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
    <BgCircles />
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={[s.screen, { backgroundColor: 'transparent' }]} keyboardShouldPersistTaps="handled">
      <Image source={require('../../assets/images/logo.png')} accessibilityLabel="Bigkid" resizeMode="contain"
        style={{ width: 160, height: 160, alignSelf: 'center', marginBottom: 8 }} />
      <Text style={[s.muted, { textAlign: 'center', marginBottom: 8 }]}>Servicios para tu hogar, con gente de confianza</Text>
      <Field label="Correo" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
      <Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry />
      {!!msg && <Text style={s.err}>{msg}</Text>}
      <Button title="Iniciar sesión" onPress={() => submit('in')} disabled={busy} />
      <Button title="Crear cuenta" onPress={() => submit('up')} disabled={busy} secondary />
      <Button title="Continuar con Google" onPress={google} disabled={busy} secondary />
    </ScrollView>
    </View>
  );
}
