import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';

type Role = 'cliente' | 'proveedor' | null;
type Ctx = { session: Session | null; role: Role; providerMissing: boolean; loading: boolean; error: boolean; refresh: () => Promise<void> };
const SessionCtx = createContext<Ctx>({ session: null, role: null, providerMissing: false, loading: true, error: false, refresh: async () => {} });
export const useAuth = () => useContext(SessionCtx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [providerMissing, setProviderMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Only a missing profiles row means "onboarding"; query errors surface as `error`.
  const loadRole = useCallback(async (s: Session | null) => {
    setError(false);
    setProviderMissing(false);
    if (!s) return setRole(null);
    const { data, error: e } = await supabase.from('profiles').select('role').eq('id', s.user.id).maybeSingle();
    if (e) return setError(true);
    setRole(data?.role ?? null);
    if (data?.role === 'proveedor') {
      const { data: p, error: pe } = await supabase.from('providers').select('profile_id').eq('profile_id', s.user.id).maybeSingle();
      if (pe) return setError(true);
      setProviderMissing(!p);
    }
  }, []);

  const load = useCallback(async (s: Session | null) => {
    setLoading(true);
    await loadRole(s);
    setLoading(false);
  }, [loadRole]);

  const uid = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    // INITIAL_SESSION fires on subscribe; reload only when the user changes so
    // TOKEN_REFRESHED / foreground SIGNED_IN don't remount the navigator.
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      const id = s?.user.id ?? null;
      if (id === uid.current) return;
      uid.current = id;
      setLoading(true);
      // Defer: supabase calls inside this callback can deadlock the auth lock.
      setTimeout(() => load(s), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [load]);

  const refresh = useCallback(() => load(session), [load, session]);
  return <SessionCtx.Provider value={{ session, role, providerMissing, loading, error, refresh }}>{children}</SessionCtx.Provider>;
}
