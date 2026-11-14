import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';

type Role = 'cliente' | 'proveedor' | null;
type Ctx = { session: Session | null; role: Role; loading: boolean; refresh: () => Promise<void> };
const SessionCtx = createContext<Ctx>({ session: null, role: null, loading: true, refresh: async () => {} });
export const useAuth = () => useContext(SessionCtx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [loading, setLoading] = useState(true);

  const loadRole = useCallback(async (s: Session | null) => {
    if (!s) return setRole(null);
    const { data } = await supabase.from('profiles').select('role').eq('id', s.user.id).maybeSingle();
    setRole(data?.role ?? null);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadRole(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      // Defer: supabase calls inside this callback can deadlock the auth lock.
      setTimeout(() => loadRole(s), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [loadRole]);

  const refresh = useCallback(() => loadRole(session), [loadRole, session]);
  return <SessionCtx.Provider value={{ session, role, loading, refresh }}>{children}</SessionCtx.Provider>;
}
