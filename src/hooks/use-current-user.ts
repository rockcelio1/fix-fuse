/**
 * Hook do usuário autenticado.
 *
 * Migrado para usar `usersService` (Fase 2) e `handleError`/`AppError`
 * (Fase 1). A regra de criação/sincronização de perfil em primeiro login
 * (incluindo guard de domínio para SSO FACOM) permanece a mesma.
 */

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { usersService, type Profile, type AppRole } from "@/services/users.service";
import { handleError } from "@/lib/errors";
import { createLogger } from "@/lib/logger";
import { toast } from "sonner";

const log = createLogger("use-current-user");

interface FetchResult {
  profile: Profile | null;
  role: AppRole | null;
  error?: string;
}

interface CurrentUserContextValue {
  user: Profile | null;
  role: AppRole | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

const CurrentUserContext = createContext<CurrentUserContextValue | null>(null);

async function fetchUserData(userId: string, metadata?: any): Promise<FetchResult> {
  const res = await usersService.getProfileWithRole(userId);
  if (!res.ok) {
    handleError(res.error.cause ?? new Error(res.error.message), {
      context: "users.getProfileWithRole",
      silent: true,
    });
    return { profile: null, role: null };
  }

  let { profile, role } = res.data;

  // Sincronização inicial: cria/atualiza perfil quando faltam campos críticos.
  if (metadata && (!profile || !profile.full_name || !profile.provider)) {
    const email = metadata.email || profile?.email || "";

    // Guard de segurança: SSO somente para domínio corporativo FACOM.
    const isSSO = metadata.provider === "sso" || metadata.iss?.includes("sso");
    if (isSSO && !email.toLowerCase().endsWith("@facom.com.br")) {
      log.warn("SSO domain mismatch", email);
      return {
        profile: null,
        role: null,
        error: "Acesso permitido apenas para contas corporativas FACOM.",
      };
    }

    const updates: any = {
      full_name: profile?.full_name || metadata.full_name || metadata.name || "",
      email,
      updated_at: new Date().toISOString(),
      email_confirmed: true,
      status: "active",
      is_active: true,
      role: profile?.role || "solicitante",
      phone: profile?.phone || "",
    };
    if (isSSO) updates.provider = "sso_saml";

    try {
      if (!profile) {
        const { data: newProfile, error: insertError } = await supabase
          .from("profiles")
          .insert({ id: userId, ...updates })
          .select()
          .single();
        if (insertError) {
          handleError(insertError, { context: "profiles.insert", silent: true });
        } else {
          profile = newProfile as Profile;
          await usersService.upsertRole(userId, "solicitante");
        }
      } else {
        profile = await usersService.updateProfile(userId, updates);
      }
    } catch (err) {
      handleError(err, { context: "users.syncOnFirstLogin", silent: true });
    }
  }

  return {
    profile: profile ?? null,
    role: role ?? ((profile?.role as AppRole) || null),
  };
}

function useCurrentUserState(): CurrentUserContextValue {
  const [user, setUser] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const initializeUser = async (userId: string, metadata?: any) => {
      const { profile, role, error } = await fetchUserData(userId, metadata);
      if (error) {
        await supabase.auth.signOut();
        toast.error(error);
        if (mounted) {
          setUser(null);
          setRole(null);
          setLoading(false);
        }
        return;
      }
      if (mounted) {
        setUser(profile);
        setRole(role);
        setLoading(false);
      }
    };

    const refresh = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!mounted) return;
      if (session?.user) await initializeUser(session.user.id, session.user.user_metadata);
      else {
        setUser(null);
        setRole(null);
        setLoading(false);
      }
    };

    refresh();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;
      if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        (event === "INITIAL_SESSION" && session)
      ) {
        if (session?.user) initializeUser(session.user.id, session.user.user_metadata);
      } else if (event === "SIGNED_OUT") {
        setUser(null);
        setRole(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const refresh = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      const { profile, role } = await fetchUserData(session.user.id, session.user.user_metadata);
      setUser(profile);
      setRole(role);
    } else {
      setUser(null);
      setRole(null);
    }
    setLoading(false);
  }, []);

  return useMemo(() => ({ user, role, loading, refresh }), [user, role, loading, refresh]);
}

export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const value = useCurrentUserState();

  return createElement(CurrentUserContext.Provider, { value }, children);
}

/**
 * Fallback seguro usado quando o hook é chamado fora do provider
 * (ex.: HMR, componentes lazy carregados durante uma transição de rota,
 * ou árvores de erro renderizadas antes da hidratação do provider).
 *
 * Em vez de lançar e quebrar toda a tela, devolvemos um estado "loading"
 * inerte. Componentes que dependem do usuário continuam exibindo seus
 * próprios placeholders, e nada quebra visualmente.
 */
const FALLBACK_CURRENT_USER: CurrentUserContextValue = {
  user: null,
  role: null,
  loading: true,
  refresh: async () => {
    /* no-op fora do provider */
  },
};

export function useCurrentUser() {
  const context = useContext(CurrentUserContext);

  if (!context) {
    if (typeof window !== "undefined") {
      log.warn(
        "useCurrentUser foi chamado fora de CurrentUserProvider; usando fallback seguro.",
      );
    }
    return FALLBACK_CURRENT_USER;
  }

  return context;
}
