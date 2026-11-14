import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

// Brand palette from the Bigkid logo: ink on warm paper.
export const colors = {
  ink: '#111111',
  paper: '#F5F4EF',
  card: '#FFFFFF',
  muted: '#6B6A65',
  border: '#D9D7CF',
  error: '#B3261E',
  warnBg: '#EDEAE0',
};

export function Field({ label, error, ...p }: { label: string; error?: string } & TextInputProps) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput style={[s.input, !!error && s.inputErr]} autoCapitalize="none" placeholderTextColor={colors.muted} {...p} />
      {!!error && <Text style={s.err}>{error}</Text>}
    </View>
  );
}

export function Button({ title, onPress, disabled, secondary }: { title: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [s.btn, secondary && s.btn2, (disabled || pressed) && { opacity: disabled ? 0.4 : 0.8 }]}>
      <Text style={[s.btnText, secondary && { color: colors.ink }]}>{title}</Text>
    </Pressable>
  );
}

export const s = StyleSheet.create({
  screen: { padding: 20, gap: 12, flexGrow: 1, justifyContent: 'center', backgroundColor: colors.paper },
  title: { fontSize: 26, fontWeight: '700', color: colors.ink, letterSpacing: -0.5 },
  field: { gap: 4 },
  label: { fontWeight: '600', color: colors.ink },
  input: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: 12, padding: 12, fontSize: 16, color: colors.ink },
  inputErr: { borderColor: colors.error },
  err: { color: colors.error },
  btn: { backgroundColor: colors.ink, padding: 15, borderRadius: 12, alignItems: 'center' },
  btn2: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.ink },
  btnText: { color: colors.paper, fontWeight: '600', fontSize: 16 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  muted: { color: colors.muted },
  card: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: 12, padding: 12 },
});

export const chip = (on: boolean) => ({
  borderWidth: 1, borderColor: on ? colors.ink : colors.border, backgroundColor: on ? colors.ink : colors.card,
  borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12,
});

export const chipText = (on: boolean) => ({ color: on ? colors.paper : colors.ink });

export const stackOptions = {
  headerStyle: { backgroundColor: colors.paper },
  headerTintColor: colors.ink,
  headerTitleStyle: { fontWeight: '700' as const },
  headerShadowVisible: false,
  contentStyle: { backgroundColor: colors.paper },
};
