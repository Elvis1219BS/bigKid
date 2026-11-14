import { Stack } from 'expo-router';

export default function ClientLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: 'Inicio' }} />
      <Stack.Screen name="providers" options={{ title: 'Proveedores' }} />
      <Stack.Screen name="provider/[id]" options={{ title: 'Proveedor' }} />
      <Stack.Screen name="request/new" options={{ title: 'Nueva solicitud' }} />
      <Stack.Screen name="requests" options={{ title: 'Mis solicitudes' }} />
      <Stack.Screen name="request/[id]" options={{ title: 'Solicitud' }} />
    </Stack>
  );
}
