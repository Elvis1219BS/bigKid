import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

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
  cube: { aspectRatio: 1.3, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border, borderBottomWidth: 3, borderBottomColor: colors.ink, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8 },
  cubeLabel: { fontWeight: '600', color: colors.ink, textAlign: 'center' },
  circle: { position: 'absolute', borderRadius: 999, backgroundColor: colors.ink, opacity: 0.06 },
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

export const tabOptions = {
  headerStyle: { backgroundColor: colors.paper },
  headerTintColor: colors.ink,
  headerShadowVisible: false,
  tabBarStyle: { backgroundColor: colors.ink, borderTopWidth: 0 },
  tabBarActiveTintColor: colors.paper,
  tabBarInactiveTintColor: colors.muted,
  sceneStyle: { backgroundColor: colors.paper },
};

export function Cube({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.timing(scale, { toValue: v, duration: 80, useNativeDriver: true }).start();
  return (
    <Animated.View style={{ flex: 1, transform: [{ scale }] }}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
        onPressIn={() => to(0.97)} onPressOut={() => to(1)} style={s.cube}>
        <MaterialCommunityIcons name={icon as never} size={32} color={colors.ink} />
        <Text style={s.cubeLabel}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

export function BgCircles() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[s.circle, { width: 220, height: 220, top: -70, right: -70 }]} />
      <View style={[s.circle, { width: 160, height: 160, bottom: 40, left: -60 }]} />
    </View>
  );
}
