import { Text, View } from 'react-native';
import { colors } from '@/components/ui';
import type { TimelineStep } from '@/lib/timeline';

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false });

export function Timeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <View style={{ gap: 14 }}>
      {steps.map((st) => (
        <View key={st.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center',
            backgroundColor: st.done ? colors.ink : 'transparent', borderWidth: st.done ? 0 : 2,
            borderColor: st.current ? colors.ink : colors.border }}>
            {st.done && <Text style={{ color: colors.paper, fontSize: 13, fontWeight: '700' }}>✓</Text>}
          </View>
          <Text style={{ flex: 1, color: st.done || st.current ? colors.ink : colors.muted, fontWeight: st.current ? '700' : '500' }}>{st.label}</Text>
          {!!st.at && <Text style={{ color: colors.muted }}>{hhmm(st.at)}</Text>}
        </View>
      ))}
    </View>
  );
}
