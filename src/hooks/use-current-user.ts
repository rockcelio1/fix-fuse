import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { type Database } from "@/integrations/supabase/types";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type AppRole = Database["public"]["Enums"]["app_role"];

async function fetchUserData(userId: string, metadata?: any) {
  try {
    const [profileRes, rolesRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
    ]);

    let profile = profileRes.data as Profile;

    // Sync profile with metadata if needed (especially for Microsoft login)
    if (metadata && (!profile || !profile.full_name || !profile.job_title)) {
      const updates = {
        full_name: profile?.full_name || metadata.full_name || metadata.name || "",
        email: profile?.email || metadata.email || "",
        job_title: profile?.job_title || metadata.job_title || "",
        updated_at: new Date().toISOString()
      };

      if (!profile) {
        const { data: newProfile } = await supabase.from("profiles").insert({
          id: userId,
          ...updates
        }).select().single();
        profile = newProfile as Profile;
      } else {
        const { data: updatedProfile } = await supabase.from("profiles").update(updates).eq("id", userId).select().single();
        profile = updatedProfile as Profile;
      }
    }

    return {
      profile: profile || null,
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

    const initializeUser = async (userId: string, metadata?: any) => {
      const { profile, role } = await fetchUserData(userId, metadata);
      if (mounted) {
        setUser(profile);
        setRole(role);
        setLoading(false);
      }
    };

    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      if (session?.user) {
        initializeUser(session.user.id, session.user.user_metadata);
      } else {
        setLoading(false);
      }
    });

    // Listen for changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;
      
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || (event === 'INITIAL_SESSION' && session)) {
        if (session?.user) {
          initializeUser(session.user.id, session.user.user_metadata);
        }
      } else if (event === 'SIGNED_OUT') {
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

  return { user, role, loading };
}
