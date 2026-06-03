/**
 * Serviço de acesso a perfis e papéis (roles).
 *
 * Substitui chamadas diretas `supabase.from("profiles" | "user_roles")`
 * espalhadas por `use-current-user`, `UserManagement`, `PrefilledProfileCard` etc.
 */

import { supabase } from "@/integrations/supabase/client";
import { run, runOrThrow } from "@/services/_base";
import type { Database } from "@/integrations/supabase/types";
import type { Result } from "@/lib/types";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type ProfileUpdate = Database["public"]["Tables"]["profiles"]["Update"];
export type AppRole = Database["public"]["Enums"]["app_role"];

export const usersService = {
  async getProfile(userId: string): Promise<Result<Profile | null>> {
    return run<Profile | null>(
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle() as any,
      "users.getProfile",
    );
  },

  async getRole(userId: string): Promise<Result<AppRole | null>> {
    const r = await run<{ role: AppRole } | null>(
      supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle() as any,
      "users.getRole",
    );
    if (!r.ok) return r;
    return { ok: true, data: (r.data?.role as AppRole) ?? null };
  },

  async getProfileWithRole(userId: string): Promise<Result<{ profile: Profile | null; role: AppRole | null }>> {
    const [profileRes, rolesRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
    ]);
    if (profileRes.error) return { ok: false, error: { message: profileRes.error.message, code: profileRes.error.code, cause: profileRes.error } };
    return {
      ok: true,
      data: {
        profile: (profileRes.data as Profile) ?? null,
        role: ((rolesRes.data?.role as AppRole) ?? null),
      },
    };
  },

  async updateProfile(userId: string, patch: ProfileUpdate): Promise<Profile> {
    return runOrThrow<Profile>(
      supabase.from("profiles").update(patch).eq("id", userId).select().single() as any,
      "users.updateProfile",
    );
  },

  async upsertRole(userId: string, role: AppRole): Promise<void> {
    await runOrThrow(
      supabase
        .from("user_roles")
        .upsert({ user_id: userId, role }, { onConflict: "user_id,role" })
        .select()
        .maybeSingle() as any,
      "users.upsertRole",
    );
  },
};
