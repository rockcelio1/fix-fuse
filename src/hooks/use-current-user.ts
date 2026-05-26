import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { type Database } from "@/integrations/supabase/types";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type AppRole = Database["public"]["Enums"]["app_role"];

async function fetchUserData(userId: string) {
  try {
    const [profileRes, rolesRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
    ]);
    return {
      profile: (profileRes.data as Profile) || null,
      role: (rolesRes.data?.role as AppRole) || null,
    };
  } catch (e) {
    console.error("fetchUserData error", e);
    return { profile: null, role: null };
  }
}

export function useCurrentUser() {
  const [user, setUser] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        // Defer Supabase calls to avoid deadlock inside the auth callback
        setTimeout(async () => {
          const { profile, role } = await fetchUserData(session.user.id);
          if (!mounted) return;
          setUser(profile);
          setRole(role);
          setLoading(false);
        }, 0);
      } else {
        setUser(null);
        setRole(null);
        setLoading(false);
      }
    });

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;
      if (session?.user) {
        const { profile, role } = await fetchUserData(session.user.id);
        if (!mounted) return;
        setUser(profile);
        setRole(role);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  return { user, role, loading };
}
