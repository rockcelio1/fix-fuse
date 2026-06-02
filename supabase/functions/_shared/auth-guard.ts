import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export type GuardResult =
  | { ok: true; userId: string; isAdmin: boolean; isStaff: boolean }
  | { ok: false; status: number; error: string };

/**
 * Validates the caller's JWT and (optionally) checks role membership.
 * Returns a typed result so the caller can short-circuit with a Response.
 */
export async function requireAuth(
  req: Request,
  opts: { requireAdmin?: boolean; requireStaff?: boolean } = {}
): Promise<GuardResult> {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return { ok: false, status: 401, error: "Não autenticado." };

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  );

  const { data: userData, error: userErr } = await supabase.auth.getUser(token);
  if (userErr || !userData?.user) {
    return { ok: false, status: 401, error: "Token inválido." };
  }
  const userId = userData.user.id;

  const { data: roles } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);

  const roleSet = new Set((roles ?? []).map((r: any) => r.role));
  const isAdmin = roleSet.has("administrador");
  const isStaff = isAdmin || roleSet.has("coordenador") || roleSet.has("tecnico");

  if (opts.requireAdmin && !isAdmin) {
    return { ok: false, status: 403, error: "Acesso restrito a administradores." };
  }
  if (opts.requireStaff && !isStaff) {
    return { ok: false, status: 403, error: "Acesso restrito à equipe técnica." };
  }

  return { ok: true, userId, isAdmin, isStaff };
}
