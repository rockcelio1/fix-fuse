import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// CORS com allowlist (SEC-006). Inline para respeitar import_map desta função.
const ALLOWED_ORIGINS = ["https://chamado.facom.com.br", "https://fix-fuse.lovable.app"];
const ALLOWED_PATTERNS = [
  /^https:\/\/[a-z0-9-]+--70461f36-ead0-4243-9c7b-236d49c91ca4\.lovable\.app$/i,
  /^https:\/\/id-preview--70461f36-ead0-4243-9c7b-236d49c91ca4\.lovable\.app$/i,
];
function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin");
  const allowed = !!origin && (ALLOWED_ORIGINS.includes(origin) || ALLOWED_PATTERNS.some((r) => r.test(origin)));
  return {
    "Access-Control-Allow-Origin": allowed ? (origin as string) : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-application-name, x-request-id",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Vary": "Origin",
  };
}
function handlePreflight(req: Request): Response | null {
  return req.method === "OPTIONS" ? new Response("ok", { headers: buildCorsHeaders(req) }) : null;
}

const SIGNUP_EMAIL_FALLBACK_MESSAGE =
  "Sua conta foi criada, mas não conseguimos enviar o e-mail de confirmação agora.";
const RESEND_EMAIL_FALLBACK_MESSAGE =
  "Não foi possível reenviar o código agora. Aguarde alguns minutos e tente novamente.";

// Administrador raiz do sistema — não pode ser rebaixado nem excluído.
const LOCKED_ADMIN_EMAIL = "cpd@facom.com.br";
async function isLockedAdmin(client: any, userId: string): Promise<boolean> {
  try {
    const { data } = await client.auth.admin.getUserById(userId);
    return (data?.user?.email || "").toLowerCase() === LOCKED_ADMIN_EMAIL;
  } catch {
    return false;
  }
}

// Helper: captura IP e user-agent para auditoria
function getRequestContext(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim()
    || req.headers.get("cf-connecting-ip")
    || req.headers.get("x-real-ip")
    || "unknown";
  const userAgent = req.headers.get("user-agent") || "unknown";
  return { ip, userAgent };
}

// Helper: registra evento de auditoria sem quebrar fluxo principal em caso de erro
async function logAuthAuditEvent(
  client: any,
  params: {
    userId: string | null;
    action: string;
    email: string;
    emailSent: boolean;
    req: Request;
    extra?: Record<string, unknown>;
  }
) {
  try {
    const { ip, userAgent } = getRequestContext(params.req);
    const description = `[${params.action}] email=${params.email} | email_enviado=${params.emailSent ? "sim" : "nao"} | ip=${ip} | ua=${userAgent.slice(0, 200)}${
      params.extra ? " | " + Object.entries(params.extra).map(([k, v]) => `${k}=${v}`).join(" | ") : ""
    }`;
    if (params.userId) {
      await client.from("user_audit_logs").insert({
        user_id: params.userId,
        action: params.action,
        description,
      });
    }
    await client.from("system_audit_logs").insert({
      user_id: params.userId,
      action: params.action,
      entity_type: "auth_event",
      entity_id: params.userId,
      ip_address: ip,
      user_agent: userAgent.slice(0, 500),
      details: {
        email: params.email,
        email_sent: params.emailSent,
        description,
        ...(params.extra || {}),
      },
    });

  } catch (err) {
    console.error("Falha ao registrar auditoria (não bloqueante):", err);
  }
}

serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req);
  const requestId = req.headers.get("x-request-id") || `req_${crypto.randomUUID()}`;
  // Injeta o request-id em todas as respostas para correlação com o front.
  (corsHeaders as Record<string, string>)["x-request-id"] = requestId;
  const jsonResp = (payload: Record<string, unknown>, status = 200) => new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  );

  const pre = handlePreflight(req);
  if (pre) {
    console.log(`[auth-v2][CORS] rid=${requestId} preflight OPTIONS origin=${req.headers.get("Origin") ?? "-"}`);
    await logValidationRouteAudit(supabaseClient, {
      requestId,
      action: "preflight",
      step: "preflight",
      req,
      status: "ok",
    });
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { action, email, password, fullName, phone, code, role } = body;
    console.log(`[auth-v2][ROUTE] rid=${requestId} action=${action ?? "-"} origin=${req.headers.get("Origin") ?? "-"} cors_origin=${corsHeaders["Access-Control-Allow-Origin"]}`);
    if (isEmailValidationAction(action)) {
      await logValidationRouteAudit(supabaseClient, {
        requestId,
        action,
        affectedUserId: getAffectedUserIdFromBody(body),
        step: "post_received",
        req,
        status: "received",
      });
    }






    if (action === "register") {
      let userId: string | null = null;
      let reusedExistingUnconfirmed = false;

      // Pré-verificação: nunca duplicar. Verifica se o e-mail já existe antes de tentar criar.
      const normalizedEmail = (email ?? "").trim().toLowerCase();
      if (!normalizedEmail) {
        return new Response(
          JSON.stringify({ success: false, error: "Informe um e-mail válido." }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: preList } = await supabaseClient.auth.admin.listUsers();
      const preExisting = preList?.users?.find(
        (u: any) => u.email?.toLowerCase() === normalizedEmail
      );

      if (preExisting) {
        if (preExisting.email_confirmed_at) {
          return new Response(
            JSON.stringify({
              success: false,
              code: "email_already_registered",
              error: "Este e-mail já está cadastrado. Faça login ou recupere sua senha.",
            }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        // Existe mas não confirmou. Não duplicamos: apenas atualizamos os dados do cadastro
        // pendente e reenviamos um novo código de verificação.
        await supabaseClient.auth.admin.updateUserById(preExisting.id, {
          password,
          user_metadata: { full_name: fullName, phone, role },
        });
        userId = preExisting.id;
        reusedExistingUnconfirmed = true;
      } else {
        const { data: authUser, error: authError } = await supabaseClient.auth.admin.createUser({
          email,
          password,
          email_confirm: false,
          user_metadata: { full_name: fullName, phone, role },
        });

        if (authError) {
          // Corrida: outro processo criou em paralelo. Recupera e reaproveita sem duplicar.
          const isExisting = (authError as any).code === "email_exists" ||
            /already.*registered|already been registered/i.test(authError.message);
          if (!isExisting) throw authError;

          const { data: list } = await supabaseClient.auth.admin.listUsers();
          const existing = list?.users?.find(
            (u: any) => u.email?.toLowerCase() === normalizedEmail
          );
          if (!existing) throw authError;

          if (existing.email_confirmed_at) {
            return new Response(
              JSON.stringify({
                success: false,
                code: "email_already_registered",
                error: "Este e-mail já está cadastrado. Faça login ou recupere sua senha.",
              }),
              { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
          await supabaseClient.auth.admin.updateUserById(existing.id, {
            password,
            user_metadata: { full_name: fullName, phone, role },
          });
          userId = existing.id;
          reusedExistingUnconfirmed = true;
        } else {
          userId = authUser.user.id;
        }
      }

      const otpArr = new Uint32Array(1); crypto.getRandomValues(otpArr);
      const otp = String(100000 + (otpArr[0] % 900000)).padStart(6, "0");
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      const encoder = new TextEncoder();
      const otpData = encoder.encode(otp);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      await supabaseClient.from("email_verification_codes").insert({
        user_id: userId,
        email: normalizedEmail,
        code_hash: codeHash,
        expires_at: expiresAt,
      });

      const emailResult = await sendEmail(supabaseClient, email, fullName, otp, userId);

      await logAuthAuditEvent(supabaseClient, {
        userId,
        action: reusedExistingUnconfirmed ? "user_signup_retry" : "user_signup",
        email: normalizedEmail,
        emailSent: emailResult.success,
        req,
        extra: { reused: reusedExistingUnconfirmed },
      });


      return new Response(JSON.stringify({
        success: true,
        userId,
        reused: reusedExistingUnconfirmed,
        emailSent: emailResult.success,
        message: reusedExistingUnconfirmed
          ? "Já havia um cadastro pendente com este e-mail. Reaproveitamos sem duplicar e enviamos um novo código."
          : "Cadastro realizado com sucesso.",
        warning: emailResult.success ? undefined : SIGNUP_EMAIL_FALLBACK_MESSAGE,
        nextStep: emailResult.success
          ? "Digite o código recebido no seu e-mail para confirmar a conta."
          : "Sua conta foi criada. Aguarde alguns minutos e use a opção Reenviar Código na tela de confirmação; se não chegar, acione o administrador.",
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "verify") {
      const normalizedEmail = String(email || "").trim().toLowerCase();
      const { data: profile, error: profileError } = await supabaseClient
        .from("profiles")
        .select("id, status")
        .ilike("email", normalizedEmail)
        .maybeSingle();

      if (profileError || !profile) throw new Error("Usuário não encontrado.");

      const encoder = new TextEncoder();
      const otpData = encoder.encode(code);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      const { data: codeData, error: codeError } = await supabaseClient
        .from("email_verification_codes")
        .select("*")
        .eq("email", normalizedEmail)
        .eq("code_hash", codeHash)
        .eq("used", false)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (codeError || !codeData) {
        throw new Error("Código inválido ou expirado.");
      }

      await supabaseClient
        .from("email_verification_codes")
        .update({ used: true, used_at: new Date().toISOString() })
        .eq("id", codeData.id);

      await supabaseClient.auth.admin.updateUserById(codeData.user_id, {
        email_confirm: true,
      });

      await supabaseClient
        .from("profiles")
        .update({ 
          status: "active", 
          email_confirmed: true, 
          email_confirmed_at: new Date().toISOString() 
        })
        .eq("id", codeData.user_id);

      await supabaseClient.rpc("send_welcome_email", { p_user_id: codeData.user_id });

      await supabaseClient.from("user_audit_logs").insert({
        user_id: codeData.user_id,
        action: "email_confirmed",
        description: "E-mail confirmado via código OTP.",
      });

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "resend") {
      const normalizedEmail = String(email || "").trim().toLowerCase();
      const { data: profile, error: profileError } = await supabaseClient
        .from("profiles")
        .select("id, full_name")
        .ilike("email", normalizedEmail)
        .maybeSingle();

      if (profileError || !profile) throw new Error("Usuário não encontrado.");

      const otpArr = new Uint32Array(1); crypto.getRandomValues(otpArr);
      const otp = String(100000 + (otpArr[0] % 900000)).padStart(6, "0");
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      const encoder = new TextEncoder();
      const otpData = encoder.encode(otp);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      await supabaseClient.from("email_verification_codes").insert({
        user_id: profile.id,
        email: normalizedEmail,
        code_hash: codeHash,
        expires_at: expiresAt,
      });

      const emailResult = await sendEmail(supabaseClient, email, profile.full_name, otp, profile.id);

      await logAuthAuditEvent(supabaseClient, {
        userId: profile.id,
        action: "verification_code_requested",
        email: normalizedEmail,
        emailSent: emailResult.success,
        req,
      });



      return new Response(JSON.stringify({
        success: emailResult.success,
        emailSent: emailResult.success,
        warning: emailResult.success ? undefined : RESEND_EMAIL_FALLBACK_MESSAGE,
        error: emailResult.success ? undefined : RESEND_EMAIL_FALLBACK_MESSAGE,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "forgot-password") {
      const normalizedEmail = String(email || "").trim().toLowerCase();
      const { data: profile, error: profileError } = await supabaseClient
        .from("profiles")
        .select("id, full_name")
        .ilike("email", normalizedEmail)
        .maybeSingle();

      if (profileError || !profile) throw new Error("Usuário não encontrado.");

      const otpArr = new Uint32Array(1); crypto.getRandomValues(otpArr);
      const otp = String(100000 + (otpArr[0] % 900000)).padStart(6, "0");
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      const encoder = new TextEncoder();
      const otpData = encoder.encode(otp);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      await supabaseClient.from("email_verification_codes").insert({
        user_id: profile.id,
        email: normalizedEmail,
        code_hash: codeHash,
        expires_at: expiresAt,
      });

      const emailResult = await invokeSendEmail(supabaseClient, buildEmailPayload({
        to: email,
        type: "recuperacao_senha",
        name: profile.full_name,
        code: otp,
        related_user_id: profile.id,
      }), "Não foi possível enviar o e-mail de recuperação. Tente novamente em instantes.");

      await logAuthAuditEvent(supabaseClient, {
        userId: profile.id,
        action: "password_reset_requested",
        email: normalizedEmail,
        emailSent: emailResult.success,
        req,
      });



      return new Response(JSON.stringify({
        success: emailResult.success,
        emailSent: emailResult.success,
        warning: emailResult.success ? undefined : "Não foi possível enviar o e-mail de recuperação agora. Aguarde alguns minutos e tente novamente.",
        error: emailResult.success ? undefined : "Não foi possível enviar o e-mail de recuperação agora. Aguarde alguns minutos e tente novamente.",
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "reset-password") {
      const { email, code, newPassword } = body;
      const normalizedEmail = String(email || "").trim().toLowerCase();

      const encoder = new TextEncoder();
      const otpData = encoder.encode(code);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      const { data: codeData, error: codeError } = await supabaseClient
        .from("email_verification_codes")
        .select("*")
        .eq("email", normalizedEmail)
        .eq("code_hash", codeHash)
        .eq("used", false)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (codeError || !codeData) {
        throw new Error("Código inválido ou expirado.");
      }

      const { error: authError } = await supabaseClient.auth.admin.updateUserById(codeData.user_id, {
        password: newPassword,
      });

      if (authError) throw authError;

      await supabaseClient
        .from("profiles")
        .update({
          force_password_change: false,
          email_confirmed: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", codeData.user_id);

      await supabaseClient
        .from("email_verification_codes")
        .update({ used: true, used_at: new Date().toISOString() })
        .eq("id", codeData.id);

      await supabaseClient.from("user_audit_logs").insert({
        user_id: codeData.user_id,
        action: "password_reset",
        description: "Senha alterada via código de recuperação.",
      });

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "check-availability") {
      const { email, phone } = body;
      const results = { emailExists: false, phoneExists: false };

      if (email) {
        const normalizedEmail = String(email).trim().toLowerCase();
        // Usamos ilike para garantir insensibilidade a maiúsculas/minúsculas
        const { data: emailData, error: emailError } = await supabaseClient
          .from("profiles")
          .select("id")
          .ilike("email", normalizedEmail)
          .maybeSingle();
        
        if (!emailError && emailData) {
          results.emailExists = true;
        }
      }

      if (phone) {
        const normalizedPhone = String(phone).replace(/\D/g, "");
        if (normalizedPhone) {
          // Buscamos perfis que tenham o mesmo telefone (removendo formatação na comparação)
          const { data: phoneData, error: phoneError } = await supabaseClient
            .from("profiles")
            .select("phone")
            .not("phone", "is", null);
          
          if (!phoneError && phoneData) {
            results.phoneExists = phoneData.some((p: any) => 
              String(p.phone || "").replace(/\D/g, "") === normalizedPhone
            );
          }
        }
      }

      return new Response(JSON.stringify({ success: true, ...results }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---------- ADMIN ACTIONS ----------

    // Todas as ações administrativas exigem que o chamador esteja autenticado
    // e tenha o papel "administrador".
    const adminActions = new Set([
      "create-user",
      "delete-user",
      "delete-duplicate-emails",
      "bulk-update-roles",
      "bulk-update-menu-permissions",
      "bulk-reset-password",
      "reset-user-password",
      "change-user-email",
      "bulk-confirm-email",
      "confirm-user-email",
      "export-participants",
    ]);

    if (adminActions.has(action)) {
      const authHeader = req.headers.get("Authorization") || "";
      const token = authHeader.replace(/^Bearer\s+/i, "");
      if (!token) {
        return new Response(JSON.stringify({ success: false, error: "Não autenticado." }), {
          status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: userData, error: userErr } = await supabaseClient.auth.getUser(token);
      const callerId = userData?.user?.id;
      if (userErr || !callerId) {
        return new Response(JSON.stringify({ success: false, error: "Sessão inválida." }), {
          status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: isAdminData } = await supabaseClient.rpc("is_admin", { _user_id: callerId });
      if (!isAdminData) {
        return new Response(JSON.stringify({ success: false, error: "Acesso restrito a administradores." }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (action === "create-user") {
        const { email: nEmail, password: nPass, fullName: nName, role: nRole } = body;
        const normalized = String(nEmail || "").trim().toLowerCase();
        if (!normalized || !nPass) {
          return jsonResp({ success: false, error: "E-mail e senha são obrigatórios." });
        }
        // Não duplicar
        const { data: list } = await supabaseClient.auth.admin.listUsers();
        const existing = list?.users?.find((u: any) => u.email?.toLowerCase() === normalized);
        if (existing) {
          return jsonResp({ success: false, code: "email_already_registered", error: "Já existe um usuário com este e-mail." });
        }
        const { data: created, error: cErr } = await supabaseClient.auth.admin.createUser({
          email: normalized,
          password: nPass,
          email_confirm: true,
          user_metadata: { full_name: nName, role: nRole },
        });
        if (cErr) throw cErr;
        const uid = created.user!.id;
        await supabaseClient.from("profiles").update({
          full_name: nName,
          status: "active",
          email_confirmed: true,
          email_confirmed_at: new Date().toISOString(),
          force_password_change: true,
          role: nRole,
        }).eq("id", uid);
        await supabaseClient.from("user_roles").delete().eq("user_id", uid);
        await supabaseClient.from("user_roles").insert({ user_id: uid, role: nRole });
        await supabaseClient.from("user_audit_logs").insert({
          user_id: uid, action: "user_created", description: `Usuário criado pelo admin com papel ${nRole}.`,
        });
        return jsonResp({ success: true, userId: uid });
      }

      if (action === "delete-user") {
        const { userId } = body;
        if (!userId) return jsonResp({ success: false, error: "userId obrigatório." });
        if (await isLockedAdmin(supabaseClient, userId)) {
          return jsonResp({ success: false, error: "O administrador raiz do sistema não pode ser excluído." });
        }
        const { error: dErr } = await supabaseClient.auth.admin.deleteUser(userId);
        if (dErr) throw dErr;
        await supabaseClient.from("profiles").delete().eq("id", userId);
        await supabaseClient.from("user_roles").delete().eq("user_id", userId);
        return jsonResp({ success: true });
      }

      if (action === "change-user-email") {
        const { userId, newEmail } = body;
        if (!userId || !newEmail) return jsonResp({ success: false, error: "userId e newEmail são obrigatórios." });
        const normalized = String(newEmail).trim().toLowerCase();
        const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRe.test(normalized)) return jsonResp({ success: false, error: "E-mail inválido." });
        if (await isLockedAdmin(supabaseClient, userId)) {
          return jsonResp({ success: false, error: "O e-mail do administrador raiz não pode ser alterado." });
        }
        // Verifica duplicidade
        const { data: list } = await supabaseClient.auth.admin.listUsers();
        const dup = list?.users?.find((u: any) => u.email?.toLowerCase() === normalized && u.id !== userId);
        if (dup) return jsonResp({ success: false, code: "email_already_registered", error: "Já existe um usuário com este e-mail." });

        const { data: oldProfile } = await supabaseClient.from("profiles").select("email").eq("id", userId).maybeSingle();
        const oldEmail = oldProfile?.email || null;

        const { error: uErr } = await supabaseClient.auth.admin.updateUserById(userId, {
          email: normalized,
          email_confirm: true,
        });
        if (uErr) throw uErr;

        await supabaseClient.from("profiles").update({
          email: normalized,
          email_confirmed: true,
          email_confirmed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }).eq("id", userId);

        await supabaseClient.from("user_audit_logs").insert({
          user_id: userId,
          created_by: callerId,
          action: "email_changed",
          description: `E-mail alterado pelo administrador de "${oldEmail || "—"}" para "${normalized}".`,
        });

        return jsonResp({ success: true, email: normalized });
      }

      if (action === "delete-duplicate-emails") {
        // Localiza e remove e-mails duplicados em profiles + participants.
        // Mantém o "melhor" registro de cada e-mail (preferência: tem conta auth > é profile > mais antigo).
        const results: { email: string; kept: string; removed: string[]; errors: string[] }[] = [];

        // 1) Carrega usuários auth (para saber quem tem conta)
        const authIds = new Set<string>();
        try {
          let page = 1;
          while (true) {
            const { data, error } = await supabaseClient.auth.admin.listUsers({ page, perPage: 1000 });
            if (error) break;
            const users = data?.users || [];
            users.forEach((u: any) => authIds.add(u.id));
            if (users.length < 1000) break;
            page += 1;
            if (page > 50) break;
          }
        } catch { /* ignore */ }

        // 2) Carrega profiles + participants
        const [profRes, partRes] = await Promise.all([
          supabaseClient.from("profiles").select("id, email, created_at"),
          supabaseClient.from("participants").select("id, email, created_at"),
        ]);
        const profileIds = new Set((profRes.data || []).map((p: any) => p.id));

        type Row = { id: string; email: string; created_at: string | null; source: "profile" | "participant"; hasAuth: boolean };
        const rows: Row[] = [];
        (profRes.data || []).forEach((p: any) => {
          if (!p.email) return;
          rows.push({ id: p.id, email: String(p.email).trim().toLowerCase(), created_at: p.created_at, source: "profile", hasAuth: authIds.has(p.id) });
        });
        (partRes.data || []).forEach((p: any) => {
          if (!p.email) return;
          if (profileIds.has(p.id)) return; // já contabilizado via profile
          rows.push({ id: p.id, email: String(p.email).trim().toLowerCase(), created_at: p.created_at, source: "participant", hasAuth: authIds.has(p.id) });
        });

        // 3) Agrupa por e-mail
        const byEmail = new Map<string, Row[]>();
        for (const r of rows) {
          if (!r.email) continue;
          const arr = byEmail.get(r.email) || [];
          arr.push(r);
          byEmail.set(r.email, arr);
        }

        // 4) Para cada grupo duplicado, decide o "kept" e remove os demais
        let totalRemoved = 0;
        let totalGroups = 0;
        for (const [email, group] of byEmail.entries()) {
          if (group.length < 2) continue;
          totalGroups += 1;

          // Nunca tocar no administrador raiz
          if (email === LOCKED_ADMIN_EMAIL) {
            results.push({ email, kept: "(protegido)", removed: [], errors: ["Administrador raiz — ignorado."] });
            continue;
          }

          // Ordenação de prioridade para manter
          const sorted = [...group].sort((a, b) => {
            if (a.hasAuth !== b.hasAuth) return a.hasAuth ? -1 : 1;
            if (a.source !== b.source) return a.source === "profile" ? -1 : 1;
            const at = a.created_at ? new Date(a.created_at).getTime() : Number.MAX_SAFE_INTEGER;
            const bt = b.created_at ? new Date(b.created_at).getTime() : Number.MAX_SAFE_INTEGER;
            return at - bt;
          });
          const kept = sorted[0];
          const toRemove = sorted.slice(1);
          const removedOk: string[] = [];
          const errs: string[] = [];

          for (const r of toRemove) {
            try {
              if (r.hasAuth) {
                const { error } = await supabaseClient.auth.admin.deleteUser(r.id);
                if (error) throw error;
              }
              if (r.source === "profile") {
                await supabaseClient.from("user_roles").delete().eq("user_id", r.id);
                await supabaseClient.from("user_menu_permissions").delete().eq("user_id", r.id);
                await supabaseClient.from("profiles").delete().eq("id", r.id);
              } else {
                await supabaseClient.from("user_menu_permissions").delete().eq("user_id", r.id);
                await supabaseClient.from("participants").delete().eq("id", r.id);
              }
              removedOk.push(r.id);
              totalRemoved += 1;
            } catch (e: any) {
              errs.push(`${r.id}: ${e?.message || "falha"}`);
            }
          }

          results.push({ email, kept: kept.id, removed: removedOk, errors: errs });
        }

        await supabaseClient.from("user_audit_logs").insert({
          user_id: callerId,
          action: "duplicate_emails_cleanup",
          description: `Limpeza de e-mails duplicados: ${totalGroups} grupo(s), ${totalRemoved} registro(s) removido(s).`,
        }).then(() => {}, () => {});

        return jsonResp({ success: true, totalGroups, totalRemoved, results });
      }

      if (action === "bulk-update-roles") {
        const { userIds, role: bRole } = body;
        if (!Array.isArray(userIds) || userIds.length === 0 || !bRole) {
          return jsonResp({ success: false, error: "Lista de usuários e papel são obrigatórios." });
        }
        const validRoles = new Set(["solicitante", "tecnico", "coordenador", "administrador"]);
        if (!validRoles.has(String(bRole))) {
          return jsonResp({ success: false, error: "Perfil informado é inválido." });
        }
        const results: any[] = [];
        const uniqueIds = Array.from(new Set(userIds.map((id: unknown) => String(id || "").trim()).filter(Boolean)));
        const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        const validIds = uniqueIds.filter((id) => uuidRe.test(id));
        uniqueIds.filter((id) => !uuidRe.test(id)).forEach((id) => {
          results.push({ userId: id, ok: false, error: "Usuário ainda não exportado para acesso ao sistema." });
        });

        const lockedIds = new Set<string>();
        if (bRole !== "administrador" && validIds.length) {
          for (const chunk of chunks(validIds, 500)) {
            const { data: lockedProfiles } = await supabaseClient
              .from("profiles")
              .select("id,email")
              .in("id", chunk)
              .ilike("email", LOCKED_ADMIN_EMAIL);
            (lockedProfiles || []).forEach((p: any) => lockedIds.add(p.id));
          }
        }

        const eligibleIds = validIds.filter((id) => !lockedIds.has(id));
        lockedIds.forEach((id) => {
          results.push({ userId: id, ok: false, error: "Administrador raiz não pode ser rebaixado." });
        });

        for (const chunk of chunks(eligibleIds, 500)) {
          try {
            const { error: delErr } = await supabaseClient.from("user_roles").delete().in("user_id", chunk);
            if (delErr) throw delErr;

            const { error: insErr } = await supabaseClient
              .from("user_roles")
              .insert(chunk.map((uid) => ({ user_id: uid, role: bRole })));
            if (insErr) throw insErr;

            const { error: profErr } = await supabaseClient.from("profiles").update({ role: bRole }).in("id", chunk);
            if (profErr) throw profErr;

            await supabaseClient.from("user_audit_logs").insert(
              chunk.map((uid) => ({
                user_id: uid,
                action: "role_changed",
                description: `Papel alterado em massa para ${bRole}.`,
              })),
            ).then(() => {}, () => {});

            chunk.forEach((uid) => results.push({ userId: uid, ok: true }));
          } catch (e: any) {
            chunk.forEach((uid) => results.push({ userId: uid, ok: false, error: e?.message || "Falha ao atualizar perfil." }));
          }
        }
        const ok = results.filter(r => r.ok).length;
        return jsonResp({ success: true, updated: ok, total: results.length, results });
      }

      if (action === "bulk-update-menu-permissions") {
        const { userIds, menuKey, allowed } = body;
        if (!Array.isArray(userIds) || userIds.length === 0 || !menuKey || typeof allowed !== "boolean") {
          return jsonResp({ success: false, error: "Usuários, menu e permissão são obrigatórios." });
        }
        const normalizedMenuKey = String(menuKey).trim();
        if (!/^[a-z0-9_:-]{2,80}$/i.test(normalizedMenuKey)) {
          return jsonResp({ success: false, error: "Menu informado é inválido." });
        }

        const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        const uniqueIds = Array.from(new Set(userIds.map((id: unknown) => String(id || "").trim()).filter(Boolean)));
        const validIds = uniqueIds.filter((id) => uuidRe.test(id));
        const results: any[] = uniqueIds
          .filter((id) => !uuidRe.test(id))
          .map((id) => ({ userId: id, ok: false, error: "Identificador de usuário inválido." }));

        for (const chunk of chunks(validIds, 500)) {
          try {
            const now = new Date().toISOString();
            const { error } = await supabaseClient.from("user_menu_permissions").upsert(
              chunk.map((uid) => ({
                user_id: uid,
                menu_key: normalizedMenuKey,
                allowed,
                updated_by: callerId,
                updated_at: now,
              })),
              { onConflict: "user_id,menu_key" },
            );
            if (error) throw error;

            await supabaseClient.from("user_audit_logs").insert(
              chunk.map((uid) => ({
                user_id: uid,
                action: "menu_permission_changed",
                description: `Menu "${normalizedMenuKey}" ${allowed ? "liberado" : "bloqueado"} em massa pelo administrador.`,
              })),
            ).then(() => {}, () => {});

            chunk.forEach((uid) => results.push({ userId: uid, ok: true }));
          } catch (e: any) {
            chunk.forEach((uid) => results.push({ userId: uid, ok: false, error: e?.message || "Falha ao atualizar permissão." }));
          }
        }

        const ok = results.filter(r => r.ok).length;
        return jsonResp({ success: true, updated: ok, total: results.length, results });
      }

      if (action === "bulk-reset-password" || action === "reset-user-password") {
        const ids: string[] = action === "reset-user-password"
          ? [body.userId].filter(Boolean)
          : (Array.isArray(body.userIds) ? body.userIds : []);
        const rawPassword = typeof body.newPassword === "string" ? body.newPassword.trim() : "";
        const newPassword: string = rawPassword || generateTemporaryPassword();
        const forceChange = body.forcePasswordChange !== false;
        if (ids.length === 0) return jsonResp({ success: false, error: "Nenhum usuário informado." });
        if (!isStrongAdminPassword(newPassword)) {
          return jsonResp({
            success: false,
            updated: 0,
            total: ids.length,
            error: "A senha temporária precisa ter no mínimo 8 caracteres, uma letra maiúscula, um número e um caractere especial. Evite senhas comuns ou fáceis de adivinhar.",
            rid: requestId,
          });
        }

        // Pré-carrega auth.users para resolver participantes/perfis sem conta.
        const authUsersById = new Map<string, any>();
        const authUsersByEmail = new Map<string, any>();
        try {
          let page = 1;
          while (true) {
            const { data: list } = await supabaseClient.auth.admin.listUsers({ page, perPage: 1000 });
            const usersPage = list?.users || [];
            usersPage.forEach((u: any) => {
              authUsersById.set(u.id, u);
              if (u.email) authUsersByEmail.set(u.email.toLowerCase(), u);
            });
            if (usersPage.length < 1000) break;
            page++;
          }
        } catch (_) { /* segue mesmo se listagem falhar */ }

        const results: any[] = [];
        const MAX_ATTEMPTS = 3;
        const isTransient = (msg: string) => /timeout|network|fetch|ECONN|temporar|rate|503|504|gateway|unavailable/i.test(msg || "");
        const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

        for (const uid of ids) {
          let attempt = 0;
          let lastError = "";
          let success = false;
          console.log(`[auth-v2][BULK-RESET] rid=${requestId} uid=${uid} start`);
          while (attempt < MAX_ATTEMPTS && !success) {
            attempt++;
            try {
              const target = await resolveUserTarget(supabaseClient, uid, authUsersById, authUsersByEmail);
              let authUser = target.authUser;
              let finalUserId = authUser?.id;

              if (!authUser) {
                if (!target.email) throw new Error("Perfil sem e-mail cadastrado — impossível redefinir a senha.");
                const created = await createConfirmedAuthUserWithFallback(supabaseClient, {
                  email: target.email,
                  password: newPassword,
                  fullName: target.fullName,
                  phone: target.phone,
                  role: target.role,
                  requestId,
                });
                authUser = created.user;
                finalUserId = created.user.id;
              } else {
                const { error } = await supabaseClient.auth.admin.updateUserById(authUser.id, { password: newPassword });
                if (error) throw error;
              }

              if (finalUserId && isUuid(finalUserId)) {
                await supabaseClient.from("profiles").update({ force_password_change: forceChange }).eq("id", finalUserId);
                await supabaseClient.from("user_audit_logs").insert({
                  user_id: finalUserId, action: "password_reset_admin",
                  description: `Senha redefinida pelo administrador${forceChange ? " (troca obrigatória no próximo login)" : ""} (rid=${requestId}, tentativas=${attempt}).`,
                });
              }
              console.log(`[auth-v2][BULK-RESET] rid=${requestId} uid=${uid} ok attempt=${attempt}`);
              results.push({ userId: uid, ok: true, rid: requestId, attempts: attempt });
              success = true;
            } catch (e: any) {
              lastError = normalizeErrorMessage(e, "Falha ao redefinir senha.");
              console.error(`[auth-v2][BULK-RESET] rid=${requestId} uid=${uid} attempt=${attempt}/${MAX_ATTEMPTS} error=${lastError}`);
              if (attempt < MAX_ATTEMPTS && isTransient(lastError)) {
                await sleep(200 * attempt);
                continue;
              }
              break;
            }
          }
          if (!success) {
            results.push({ userId: uid, ok: false, error: lastError || "Falha ao redefinir senha.", rid: requestId, attempts: attempt });
          }
        }
        const ok = results.filter(r => r.ok).length;
        const firstError = results.find(r => !r.ok)?.error;
        return jsonResp({
          success: ok > 0,
          updated: ok,
          total: results.length,
          results,
          firstError,
          error: ok > 0 ? undefined : firstError || "Nenhuma senha foi redefinida.",
          rid: requestId,
        });
      }


      if (action === "bulk-confirm-email" || action === "confirm-user-email") {
        const ids: string[] = action === "confirm-user-email"
          ? [body.userId].filter(Boolean)
          : (Array.isArray(body.userIds) ? body.userIds : []);
        console.log(`[auth-v2][BULK-CONFIRM] rid=${requestId} action=${action} ids=${ids.length}`);
        if (ids.length === 0) return jsonResp({ success: false, error: "Nenhum usuário informado." });


        // Pré-carrega todos os usuários do auth para identificar quem ainda não tem conta
        const authUsersById = new Map<string, any>();
        const authUsersByEmail = new Map<string, any>();
        try {
          let page = 1;
          while (true) {
            const { data: list } = await supabaseClient.auth.admin.listUsers({ page, perPage: 1000 });
            const usersPage = list?.users || [];
            usersPage.forEach((u: any) => {
              authUsersById.set(u.id, u);
              if (u.email) authUsersByEmail.set(u.email.toLowerCase(), u);
            });
            if (usersPage.length < 1000) break;
            page++;
          }
        } catch (_) { /* segue mesmo se listagem falhar */ }

        const results: any[] = [];
        for (const uid of ids) {
          try {
            const target = await resolveUserTarget(supabaseClient, uid, authUsersById, authUsersByEmail);
            let authUser = target.authUser;
            let finalUserId = authUser?.id || (target.profile?.id && isUuid(target.profile.id) ? target.profile.id : uid);

            if (authUser) {
              // Usuário já existe no auth: apenas marca como confirmado
              const { error } = await supabaseClient.auth.admin.updateUserById(authUser.id, { email_confirm: true });
              if (error) throw error;
            } else {
              // Não existe no auth: cria conta confirmada com senha padrão (sem envio de e-mail)
              if (!target.email) {
                throw new Error("Usuário sem e-mail cadastrado em perfil, participante ou autenticação.");
              }
              const created = await createConfirmedAuthUserWithFallback(supabaseClient, {
                email: target.email,
                password: generateTemporaryPassword(),
                fullName: target.fullName,
                phone: target.phone,
                role: target.role,
                requestId,
              });
              finalUserId = created.user.id;
              authUser = created.user;

              // Garante papel coerente em user_roles
              const desiredRole = (target.role || "solicitante") as any;
              await supabaseClient.from("user_roles").delete().eq("user_id", finalUserId);
              await supabaseClient.from("user_roles").insert({ user_id: finalUserId, role: desiredRole });
            }

            const confirmedEmail = target.email || normalizeEmail(authUser?.email);
            if (!confirmedEmail) throw new Error("Usuário sem e-mail válido para confirmar.");

            await supabaseClient.from("profiles").upsert({
              id: finalUserId,
              email: confirmedEmail,
              full_name: sanitizeFullName(target.fullName, confirmedEmail),
              phone: sanitizePhone(target.phone),
              role: target.role || "solicitante",
              email_confirmed: true,
              email_confirmed_at: new Date().toISOString(),
              status: "active",
              is_active: true,
              force_password_change: target.hadAuth ? undefined : true,
              updated_at: new Date().toISOString(),
            }, { onConflict: "id" });

            await supabaseClient.from("user_roles").delete().eq("user_id", finalUserId);
            await supabaseClient.from("user_roles").insert({ user_id: finalUserId, role: (target.role || "solicitante") as any });

            await supabaseClient.from("user_audit_logs").insert({
              user_id: finalUserId,
              created_by: callerId,
              action: "email_confirmed_admin",
              description: `[rid=${requestId}] ${target.hadAuth
                ? "E-mail confirmado pelo administrador (sem envio de e-mail)."
                : "Conta criada e e-mail confirmado pelo administrador (sem envio de e-mail)."}`,
            });
            await logValidationRouteAudit(supabaseClient, {
              requestId,
              action,
              affectedUserId: finalUserId,
              step: target.hadAuth ? "email_confirmed_existing_auth" : "email_confirmed_created_auth",
              req,
              status: "ok",
              details: { original_user_id: uid, email: confirmedEmail },
            });
            results.push({ userId: finalUserId, originalUserId: uid, email: confirmedEmail, ok: true, rid: requestId });
          } catch (e: any) {
            const message = normalizeErrorMessage(e, "Falha ao confirmar ou criar o usuário.");
            console.error(`[auth-v2][BULK-CONFIRM] rid=${requestId} falha uid=${uid} err=${message}`, normalizeErrorDetails(e));
            await logValidationRouteAudit(supabaseClient, {
              requestId,
              action,
              affectedUserId: isUuid(uid) ? uid : null,
              step: "email_confirm_failed",
              req,
              status: "failed",
              details: { original_user_id: uid, error: message, raw_error: normalizeErrorDetails(e) },
            });
            results.push({ userId: uid, ok: false, error: message, rid: requestId });
          }
        }
        const ok = results.filter(r => r.ok).length;
        const firstError = results.find(r => !r.ok)?.error;
        return jsonResp({ success: true, updated: ok, total: results.length, results, firstError, rid: requestId });
      }

      if (action === "export-participants") {
        const onlyEmail = String(body.email || "").trim().toLowerCase();
        const participantId = String(body.participantId || "").trim();
        let participantsQuery = supabaseClient.from("participants").select("*");
        if (participantId && isUuid(participantId)) participantsQuery = participantsQuery.eq("id", participantId);
        if (onlyEmail) participantsQuery = participantsQuery.ilike("email", onlyEmail);
        const { data: participants } = await participantsQuery;
        const existingEmails = new Set<string>();
        const existingAuthByEmail = new Map<string, any>();
        try {
          let page = 1;
          while (true) {
            const { data: list } = await supabaseClient.auth.admin.listUsers({ page, perPage: 1000 });
            const usersPage = list?.users || [];
            usersPage.forEach((u: any) => {
              const userEmail = normalizeEmail(u.email);
              if (userEmail) {
                existingEmails.add(userEmail);
                existingAuthByEmail.set(userEmail, u);
              }
            });
            if (usersPage.length < 1000) break;
            page++;
          }
        } catch (_) { /* segue; createUser validará duplicidade */ }
        let imported = 0, skipped = 0;
        const errors: any[] = [];
        for (const p of participants || []) {
          const em = (p.email || "").trim().toLowerCase();
          if (!em) { skipped++; continue; }
          try {
            const existingAuth = existingAuthByEmail.get(em);
            if (existingAuth) {
              await supabaseClient.auth.admin.updateUserById(existingAuth.id, { email_confirm: true });
              await supabaseClient.from("profiles").upsert({
                id: existingAuth.id,
                email: em,
                full_name: p.full_name || existingAuth.user_metadata?.full_name || em,
                phone: p.phone || existingAuth.user_metadata?.phone || null,
                status: "active",
                is_active: true,
                email_confirmed: true,
                email_confirmed_at: new Date().toISOString(),
                force_password_change: true,
                role: normalizeRole(p.internal_role),
                updated_at: new Date().toISOString(),
              }, { onConflict: "id" });
              await supabaseClient.from("user_roles").delete().eq("user_id", existingAuth.id);
              await supabaseClient.from("user_roles").insert({ user_id: existingAuth.id, role: normalizeRole(p.internal_role) as any });
              imported++;
              continue;
            }
            if (existingEmails.has(em)) { skipped++; continue; }
            const created = await createConfirmedAuthUserWithFallback(supabaseClient, {
              email: em,
              password: generateTemporaryPassword(),
              fullName: p.full_name,
              phone: p.phone,
              role: normalizeRole(p.internal_role),
              requestId,
            });
            const uid = created.user.id;
            await supabaseClient.from("profiles").upsert({
              id: uid,
              email: em,
              full_name: sanitizeFullName(p.full_name, em),
              phone: sanitizePhone(p.phone),
              status: "active",
              is_active: true,
              email_confirmed: true,
              email_confirmed_at: new Date().toISOString(),
              force_password_change: true,
              role: normalizeRole(p.internal_role),
              updated_at: new Date().toISOString(),
            }, { onConflict: "id" });
            await supabaseClient.from("user_roles").insert({ user_id: uid, role: (p.internal_role || "solicitante") as any });
            existingEmails.add(em);
            imported++;
          } catch (e: any) {
            errors.push({ email: em, error: normalizeErrorMessage(e, "Falha ao exportar participante."), rid: requestId });
          }
        }
        return jsonResp({ success: true, summary: { imported, skipped, errors } });
      }
    }

    return new Response(JSON.stringify({ success: false, error: "Ação inválida." }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (error: any) {
    console.error("Function error:", error);
    const friendly = normalizeErrorMessage(error, "Não foi possível concluir a operação. Tente novamente em instantes.");
    return new Response(JSON.stringify({ success: false, error: friendly }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function normalizeEmail(value: unknown): string {
  const email = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

function normalizeRole(value: unknown): string {
  const role = String(value || "").trim();
  return ["solicitante", "tecnico", "coordenador", "administrador"].includes(role) ? role : "solicitante";
}

function generateTemporaryPassword(length = 14): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*?";
  const all = upper + lower + digits + symbols;
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  const required = [upper, lower, digits, symbols].map((set, index) => set[bytes[index] % set.length]);
  const rest = Array.from({ length: Math.max(0, length - required.length) }, (_, index) => all[bytes[index + required.length] % all.length]);
  return [...required, ...rest].sort(() => crypto.getRandomValues(new Uint32Array(1))[0] - 2147483648).join("");
}

export function isStrongAdminPassword(password: string): boolean {
  return password.length >= 8
    && /[A-Z]/.test(password)
    && /\d/.test(password)
    && /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`%&*?]/.test(password);
}

function sanitizeFullName(value: unknown, fallbackEmail?: string): string {
  const name = String(value || "").trim().replace(/[\x00-\x1F\x7F]/g, " ").replace(/\s+/g, " ").slice(0, 255);
  if (name.length >= 2) return name;
  const fallback = String(fallbackEmail || "Usuário").trim();
  return fallback.length >= 2 ? fallback.slice(0, 255) : "Usuário";
}

function sanitizePhone(value: unknown): string | null {
  const raw = String(value || "").trim();
  return raw ? raw.slice(0, 40) : null;
}

function normalizeErrorMessage(error: unknown, fallback: string): string {
  const asAny = error as any;
  const rawMessage = String(
    error instanceof Error ? error.message :
    typeof error === "string" ? error :
    asAny?.message || asAny?.error_description || asAny?.error || ""
  );
  const code = String(asAny?.code || asAny?.error_code || "").toLowerCase();
  if (code === "weak_password" || /weak|easy to guess|known to be weak|pwned|leaked/i.test(rawMessage)) {
    return "A senha informada é fraca, comum ou já apareceu em vazamentos públicos. Use a senha temporária sugerida ou crie outra com 8+ caracteres, maiúscula, número e caractere especial.";
  }
  if (code === "same_password" || /different from the old password|same.?password/i.test(rawMessage)) {
    return "A nova senha precisa ser diferente da senha atual. Escolha uma senha que você ainda não tenha usado nesta conta.";
  }
  if (code === "over_request_rate_limit" || /rate limit|too many requests/i.test(rawMessage)) {
    return "Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente novamente.";
  }
  if (code === "invalid_credentials" || /invalid.*credentials|invalid login/i.test(rawMessage)) {
    return "E-mail ou senha incorretos. Verifique seus dados e tente novamente.";
  }
  if (code === "email_not_confirmed" || /email.*not.*confirmed/i.test(rawMessage)) {
    return "E-mail ainda não confirmado. Verifique sua caixa de entrada para ativar a conta.";
  }
  if (code === "user_not_found" || /user.*not.*found/i.test(rawMessage)) {
    return "Usuário não encontrado no sistema.";
  }
  if (/otp|token|code.*(expired|invalid)|invalid.*code/i.test(rawMessage)) {
    return "Código inválido ou expirado. Solicite um novo código de recuperação.";
  }
  if (/network|fetch failed|timeout|econnreset/i.test(rawMessage)) {
    return "Falha de comunicação com o servidor. Verifique sua conexão e tente novamente.";
  }
  if (asAny?.name === "AuthRetryableFetchError" || asAny?.status === 500) {
    return "Falha interna do serviço de autenticação. Tente novamente em instantes.";
  }
  // Se a mensagem original ainda estiver em inglês, devolve o fallback em PT-BR
  if (rawMessage && /[a-zA-Z]/.test(rawMessage) && !/[áéíóúãõçÁÉÍÓÚÃÕÇ]/.test(rawMessage) && /\b(the|is|not|failed|error|invalid|password|user|email|request)\b/i.test(rawMessage)) {
    return fallback;
  }
  if (rawMessage && rawMessage !== "{}") return rawMessage;
  return fallback;
}

function isEmailValidationAction(action: unknown): action is string {
  return [
    "register",
    "verify",
    "resend",
    "forgot-password",
    "reset-password",
    "check-availability",
    "bulk-confirm-email",
    "confirm-user-email",
    "change-user-email",
  ].includes(String(action || ""));
}

function getAffectedUserIdFromBody(body: Record<string, unknown>): string | null {
  const userId = String(body.userId || "").trim();
  if (isUuid(userId)) return userId;
  const userIds = Array.isArray(body.userIds) ? body.userIds : [];
  const firstUuid = userIds.map((id) => String(id || "").trim()).find((id) => isUuid(id));
  return firstUuid || null;
}

async function logValidationRouteAudit(
  client: any,
  params: {
    requestId: string;
    action: string;
    step: string;
    req: Request;
    status: "received" | "ok" | "failed";
    affectedUserId?: string | null;
    details?: Record<string, unknown>;
  },
) {
  try {
    const { ip, userAgent } = getRequestContext(params.req);
    await client.from("system_audit_logs").insert({
      user_id: params.affectedUserId || null,
      action: "auth_v2_validation_route",
      entity_type: "auth_validation",
      entity_id: params.affectedUserId || null,
      ip_address: ip,
      user_agent: userAgent.slice(0, 500),
      details: {
        rid: params.requestId,
        route: params.action,
        step: params.step,
        status: params.status,
        affected_user_id: params.affectedUserId || null,
        ...(params.details || {}),
      },
    });
  } catch (err) {
    console.error(`[auth-v2][AUDIT] rid=${params.requestId} falha ao registrar auditoria`, normalizeErrorDetails(err));
  }
}

async function createConfirmedAuthUserWithFallback(
  client: any,
  params: { email: string; password: string; fullName?: string | null; phone?: string | null; role?: string | null; requestId: string },
) {
  const email = normalizeEmail(params.email);
  if (!email) throw new Error("E-mail inválido para criação do usuário.");
  const metadata = {
    full_name: sanitizeFullName(params.fullName, email),
    phone: sanitizePhone(params.phone),
    role: normalizeRole(params.role),
  };

  const createResult = await client.auth.admin.createUser({
    email,
    password: params.password,
    email_confirm: true,
    user_metadata: metadata,
  });

  if (!createResult.error && createResult.data?.user) {
    return { user: createResult.data.user, createdBy: "admin.createUser" };
  }

  const createError = createResult.error;
  console.error(`[auth-v2][CREATE-USER] rid=${params.requestId} admin.createUser falhou email=${email}`, normalizeErrorDetails(createError));

  const existing = await findAuthUserByEmail(client, email);
  if (existing) {
    const { error: updateError } = await client.auth.admin.updateUserById(existing.id, {
      email_confirm: true,
      user_metadata: { ...(existing.user_metadata || {}), ...metadata },
    });
    if (updateError) throw updateError;
    return { user: { ...existing, email, user_metadata: { ...(existing.user_metadata || {}), ...metadata } }, createdBy: "existing_email" };
  }

  const signUpResult = await client.auth.signUp({
    email,
    password: params.password,
    options: { data: metadata },
  });
  if (signUpResult.error || !signUpResult.data?.user) {
    const signUpMessage = normalizeErrorMessage(signUpResult.error, "Falha ao criar usuário pela rota alternativa.");
    const createMessage = normalizeErrorMessage(createError, "Falha ao criar usuário.");
    throw new Error(`${createMessage} Rota alternativa: ${signUpMessage}`);
  }

  const { error: confirmError } = await client.auth.admin.updateUserById(signUpResult.data.user.id, {
    email_confirm: true,
    user_metadata: metadata,
  });
  if (confirmError) throw confirmError;

  return { user: { ...signUpResult.data.user, email, user_metadata: metadata }, createdBy: "auth.signUp" };
}

async function findAuthUserByEmail(client: any, email: string) {
  let page = 1;
  while (true) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return null;
    const found = (data?.users || []).find((u: any) => normalizeEmail(u.email) === email);
    if (found) return found;
    if ((data?.users || []).length < 1000) return null;
    page++;
    if (page > 100) return null;
  }
}

async function resolveUserTarget(
  supabaseClient: any,
  rawId: string,
  authUsersById: Map<string, any>,
  authUsersByEmail: Map<string, any>,
) {
  const originalId = String(rawId || "").trim();
  const participantId = originalId.startsWith("participant-") ? originalId.replace(/^participant-/, "") : "";
  let profile: any = null;
  let participant: any = null;

  if (isUuid(originalId)) {
    const { data } = await supabaseClient
      .from("profiles")
      .select("id,email,full_name,phone,role")
      .eq("id", originalId)
      .maybeSingle();
    profile = data || null;
  }

  if (isUuid(participantId)) {
    const { data } = await supabaseClient
      .from("participants")
      .select("id,email,full_name,phone,internal_role")
      .eq("id", participantId)
      .maybeSingle();
    participant = data || null;
  } else if (!profile && isUuid(originalId)) {
    const { data } = await supabaseClient
      .from("participants")
      .select("id,email,full_name,phone,internal_role")
      .eq("id", originalId)
      .maybeSingle();
    participant = data || null;
  }

  const profileEmail = normalizeEmail(profile?.email);
  const participantEmail = normalizeEmail(participant?.email);
  let authUser = (isUuid(originalId) ? authUsersById.get(originalId) : null)
    || (profileEmail ? authUsersByEmail.get(profileEmail) : null)
    || (participantEmail ? authUsersByEmail.get(participantEmail) : null)
    || null;

  if (!profile && authUser?.id) {
    const { data } = await supabaseClient
      .from("profiles")
      .select("id,email,full_name,phone,role")
      .eq("id", authUser.id)
      .maybeSingle();
    profile = data || null;
  }

  const email = profileEmail || participantEmail || normalizeEmail(authUser?.email);
  const fullName = profile?.full_name || participant?.full_name || authUser?.user_metadata?.full_name || email || "Usuário";
  const phone = profile?.phone || participant?.phone || authUser?.user_metadata?.phone || null;
  const role = normalizeRole(profile?.role || participant?.internal_role || authUser?.user_metadata?.role);

  return {
    profile,
    participant,
    authUser,
    hadAuth: Boolean(authUser),
    email,
    fullName,
    phone,
    role,
  };
}

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function sendEmail(
  supabaseClient: any,
  recipientEmail: string,
  fullName: string,
  otp: string,
  relatedUserId?: string | null,
) {
  assertValidOtp(otp);
  return await invokeSendEmail(supabaseClient, buildEmailPayload({
    to: recipientEmail,
    type: "confirmacao_cadastro",
    name: fullName || "usuário",
    code: otp,
    related_user_id: relatedUserId || undefined,
  }), "Erro ao enviar e-mail de confirmação.");
}

async function invokeSendEmail(supabaseClient: any, body: Record<string, unknown>, errorMessage: string) {
  try {
    const senderDomain = "notify.chamado.facom.com.br";
    const html = buildAuthEmailHtml(body);
    const text = buildAuthEmailText(body);
    const unsubscribeToken = crypto.randomUUID();
    const label = String(body.context || body.type || "auth_email");
    const messageId = `${label}-${crypto.randomUUID()}`;
    const idempotencyKey = `${String(body.type || "auth_email")}:${String(body.to)}:${String(body.code)}`;

    await supabaseClient.from("email_unsubscribe_tokens").insert({
      token: unsubscribeToken,
      email: String(body.to),
    });

    const payload = {
      message_id: messageId,
      to: String(body.to),
      from: `Sistema de chamados FACOM <noreply@${senderDomain}>`,
      sender_domain: senderDomain,
      subject: String(body.subject),
      html,
      text,
      purpose: "transactional",
      label,
      idempotency_key: idempotencyKey,
      unsubscribe_token: unsubscribeToken,
      queued_at: new Date().toISOString(),
    };

    // Enqueue into auth_emails queue; process-email-queue handles delivery with retries.
    const { error: enqueueError } = await supabaseClient.rpc("enqueue_email", {
      message: payload,
      queue_name: "auth_emails",
    });

    if (enqueueError) throw enqueueError;

    // Trigger the queue processor immediately so the user doesn't wait for the next cron tick.
    try {
      await supabaseClient.functions.invoke("process-email-queue", { body: {} });
    } catch (invokeErr) {
      console.warn("process-email-queue immediate invoke failed (will run on cron):", invokeErr);
    }

    await logEmailDeliverySuccess(supabaseClient, body);
    return { success: true };
  } catch (error) {
    console.error("auth email enqueue error:", error);
    await logEmailDeliveryFailure(supabaseClient, body, errorMessage, error);
    return { success: false, error: errorMessage };
  }
}

function buildAuthEmailHtml(body: Record<string, unknown>) {
  const name = escapeHtml(String(body.name || "usuário"));
  const code = escapeHtml(String(body.code || ""));
  const isRecovery = body.type === "recuperacao_senha";
  return `
    <!doctype html>
    <html lang="pt-BR">
    <head>
      <meta charset="utf-8">
      <meta name="color-scheme" content="light only">
      <meta name="supported-color-schemes" content="light">
    </head>
    <body style="margin:0; padding:0; background-color:#ffffff; color:#111827;">
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111827; background-color: #ffffff;">
      <h1 style="margin: 0 0 16px; color: #0f172a;">CHAMADOS FACOM</h1>
      <p>Olá, ${name}.</p>
      <p>${isRecovery ? "Use o código abaixo para recuperar sua senha:" : "Use o código abaixo para confirmar seu cadastro:"}</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0; border-collapse:collapse;">
        <tr>
          <td align="center" bgcolor="#ffffff" style="background-color:#ffffff; border:2px solid #2563eb; border-radius:12px; padding:20px; color:#2563eb !important; font-family:'Courier New', monospace; font-size:36px; font-weight:700; letter-spacing:10px; line-height:1.2; mso-line-height-rule:exactly;">
            <span style="color:#2563eb !important; font-family:'Courier New', monospace; font-size:36px; font-weight:700; letter-spacing:10px;">${code}</span>
          </td>
        </tr>
      </table>
      <p style="text-align:center; font-size:16px; color:#111827;">Código de recuperação: <strong style="color:#111827; font-family:'Courier New', monospace;">${code}</strong></p>
      <p>Este código expira em 15 minutos. Se você não solicitou este acesso, ignore este e-mail.</p>
      <p style="margin-top: 32px; font-size: 12px; color: #64748b;">FACOM F de Almeida Construções LTDA</p>
    </div>
    </body>
    </html>
  `;

}

function buildAuthEmailText(body: Record<string, unknown>) {
  const isRecovery = body.type === "recuperacao_senha";
  return `CHAMADOS FACOM\n\nOlá, ${String(body.name || "usuário")}.\n${isRecovery ? "Use o código abaixo para recuperar sua senha:" : "Use o código abaixo para confirmar seu cadastro:"}\n\n${String(body.code || "")}\n\nEste código expira em 15 minutos.`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      '"': "&quot;",
    };
    return entities[char];
  });
}

async function logEmailDeliverySuccess(supabaseClient: any, body: Record<string, unknown>) {
  const recipientEmail = typeof body.to === "string" ? body.to : null;
  if (!recipientEmail) return;
  const subject = typeof body.subject === "string" ? body.subject : null;
  const context = typeof body.context === "string" ? body.context : typeof body.type === "string" ? body.type : "auth_email";
  const relatedUserId = typeof body.related_user_id === "string" ? body.related_user_id : null;

  const { error } = await supabaseClient.from("email_send_logs").insert({
    recipient_email: recipientEmail,
    email_to: recipientEmail,
    from_email: "noreply@notify.chamado.facom.com.br",
    subject,
    template_name: context,
    context,
    status: "sent",
    sent_at: new Date().toISOString(),
    provider: "lovable_emails",
    related_user_id: relatedUserId,
    metadata: { source: "auth-v2" },
  });
  if (error) console.error("email success log insert failed:", error);
}

async function logEmailDeliveryFailure(
  supabaseClient: any,
  body: Record<string, unknown>,
  message: string,
  details: unknown,
) {
  const safeDetails = normalizeErrorDetails(details);
  const recipientEmail = typeof body.to === "string" ? body.to : null;
  const subject = typeof body.subject === "string" ? body.subject : null;
  const context = typeof body.context === "string" ? body.context : typeof body.type === "string" ? body.type : "auth_email";
  const relatedUserId = typeof body.related_user_id === "string" ? body.related_user_id : null;

  const { error: systemLogError } = await supabaseClient.from("system_logs").insert({
    module: "auth",
    event_type: "email_delivery_failed",
    severity: "error",
    status: "failed",
    description: message,
    user_id: relatedUserId,
    user_email: recipientEmail,
    context: {
      email_type: body.type ?? null,
      subject,
      recipient_email: recipientEmail,
      details: safeDetails,
    },
  });
  if (systemLogError) console.error("system log insert failed:", systemLogError);

  if (recipientEmail) {
    const { error: emailLogError } = await supabaseClient.from("email_send_logs").insert({
      recipient_email: recipientEmail,
      email_to: recipientEmail,
      subject,
      template_name: context,
      context,
      status: "failed",
      error_message: message,
      provider: "lovable_emails",
      related_user_id: relatedUserId,
      metadata: { source: "auth-v2", details: safeDetails },
    });
    if (emailLogError) console.error("email log insert failed:", emailLogError);
  }
}

function normalizeErrorDetails(details: unknown) {
  if (details instanceof Error) {
    return { name: details.name, message: details.message, stack: details.stack };
  }
  try {
    return JSON.parse(JSON.stringify(details));
  } catch (_error) {
    return { message: String(details) };
  }
}

export function assertValidOtp(otp: unknown): asserts otp is string {
  if (typeof otp !== "string" || !/^\d{4,8}$/.test(otp.trim())) {
    throw new Error("Código de confirmação inválido — não pode ser enviado vazio.");
  }
}

export function buildEmailPayload(params: {
  to: string;
  type: "confirmacao_cadastro" | "recuperacao_senha";
  name?: string | null;
  code: string;
  related_user_id?: string;
}) {
  assertValidOtp(params.code);
  const subjects: Record<string, string> = {
    confirmacao_cadastro: "Código de confirmação - Sistema de chamados FACOM",
    recuperacao_senha: "Recuperação de senha - Sistema de chamados FACOM",
  };
  const subject = subjects[params.type];
  if (!subject) throw new Error("Tipo de e-mail desconhecido.");
  return {
    to: params.to,
    subject,
    type: params.type,
    name: params.name || "usuário",
    code: params.code.trim(),
    context: params.type,
    ...(params.related_user_id ? { related_user_id: params.related_user_id } : {}),
  };
}
