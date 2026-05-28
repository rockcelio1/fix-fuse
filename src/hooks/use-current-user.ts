import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { type Database } from "@/integrations/supabase/types";
import { toast } from "sonner";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type AppRole = Database["public"]["Enums"]["app_role"];

async function fetchUserData(userId: string, metadata?: any) {
  try {
    const [profileRes, rolesRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
    ]);

    let profile = profileRes.data as Profile;

    // Sync profile with metadata if needed
    if (metadata && (!profile || !profile.full_name || !profile.provider)) {
      const email = metadata.email || profile?.email || "";
      
      // Additional security: Ensure SSO users are from the correct domain
      const isSSO = metadata.provider === 'sso' || metadata.iss?.includes('sso');
      if (isSSO && !email.toLowerCase().endsWith('@facom.com.br')) {
        console.error("Access denied: SSO domain mismatch", email);
        return { profile: null, role: null, error: "Acesso permitido apenas para contas corporativas FACOM." };
      }

      const updates: any = {
        full_name: profile?.full_name || metadata.full_name || metadata.name || "",
        email: email,
        updated_at: new Date().toISOString(),
        email_confirmed: true,
        status: 'active',
        is_active: true,
        role: profile?.role || 'solicitante', // Default role as requested
        phone: profile?.phone || "", // Ensure phone is empty or kept
      };

      if (isSSO) {
        updates.provider = 'sso_saml';
      }

      if (!profile) {
        const { data: newProfile, error: insertError } = await supabase.from("profiles").insert({
          id: userId,
          ...updates
        }).select().single();
        
        if (insertError) {
           console.error("Error creating profile", insertError);
        } else {
          profile = newProfile as Profile;
          
          // Sync with user_roles table for consistency with existing system
          await supabase.from("user_roles").insert({
            user_id: userId,
            role: 'solicitante'
          }).onConflict(['user_id', 'role']).ignore();
        }
      } else {
        const { data: updatedProfile } = await supabase.from("profiles").update(updates).eq("id", userId).select().single();
        profile = updatedProfile as Profile;
      }
    }

    return {
      profile: profile || null,
      role: (rolesRes.data?.role as AppRole) || (profile?.role as AppRole) || null,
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
