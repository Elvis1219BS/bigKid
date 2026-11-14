import { Link } from 'expo-router';
import { Text, View } from 'react-native';

// Placeholder: replaced by Task 9.
export default function ClientHome() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <Text style={{ fontSize: 22 }}>Inicio (cliente)</Text>
      <Link href="/settings">Ajustes</Link>
    </View>
  );
}
