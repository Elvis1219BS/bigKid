import { Link } from 'expo-router';
import { Text, View } from 'react-native';

// Placeholder: replaced by Task 10.
export default function ProviderHome() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <Text style={{ fontSize: 22 }}>Inicio (proveedor)</Text>
      <Link href="/settings">Ajustes</Link>
    </View>
  );
}
