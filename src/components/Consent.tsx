import Constants from 'expo-constants';
import { Linking, Pressable, Text, View } from 'react-native';
import { s } from '@/components/ui';

export function Consent({ value, onChange, error }: { value: boolean; onChange: (v: boolean) => void; error?: string }) {
  const url: string = Constants.expoConfig?.extra?.privacyPolicyUrl ?? '';
  return (
    <View style={{ gap: 4 }}>
      <View style={s.row}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} onPress={() => onChange(!value)}
          style={{ width: 24, height: 24, borderWidth: 2, borderColor: '#208AEF', alignItems: 'center', justifyContent: 'center' }}>
          {value && <Text style={{ color: '#208AEF', fontWeight: '700' }}>✓</Text>}
        </Pressable>
        <Text style={{ flex: 1 }}>
          Acepto la{' '}
          <Text style={{ color: '#208AEF', textDecorationLine: 'underline' }} onPress={() => Linking.openURL(url)}>
            política de privacidad
          </Text>
        </Text>
      </View>
      {!!error && <Text style={s.err}>{error}</Text>}
    </View>
  );
}
