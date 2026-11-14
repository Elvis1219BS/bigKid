import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

export function Field({ label, error, ...p }: { label: string; error?: string } & TextInputProps) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput style={[s.input, !!error && s.inputErr]} autoCapitalize="none" {...p} />
      {!!error && <Text style={s.err}>{error}</Text>}
    </View>
  );
}

export function Button({ title, onPress, disabled, secondary }: { title: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={[s.btn, secondary && s.btn2, disabled && { opacity: 0.5 }]}>
      <Text style={[s.btnText, secondary && { color: '#208AEF' }]}>{title}</Text>
    </Pressable>
  );
}

export const s = StyleSheet.create({
  screen: { padding: 20, gap: 12, flexGrow: 1, justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '700' },
  field: { gap: 4 },
  label: { fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#bbb', borderRadius: 8, padding: 10, fontSize: 16 },
  inputErr: { borderColor: '#d33' },
  err: { color: '#d33' },
  btn: { backgroundColor: '#208AEF', padding: 14, borderRadius: 8, alignItems: 'center' },
  btn2: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#208AEF' },
  btnText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
});

export const chip = (on: boolean) => ({
  borderWidth: 1, borderColor: on ? '#208AEF' : '#bbb', backgroundColor: on ? '#208AEF' : 'transparent',
  borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12,
});
