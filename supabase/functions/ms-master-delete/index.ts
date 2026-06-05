import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4"
import * as bcrypt from "https://deno.land/x/bcrypt@v0.4.1/mod.ts"

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const ALLOWED_TABLES = new Set([
  'internal_groups',
  'microsoft_365_sync_history',
  'system_audit_logs',
  'participants',
])

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const token = authHeader.replace('Bearer ', '')
    const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: claimsData, error: claimsError } = await authClient.auth.getClaims(token)
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    const userId = claimsData.claims.sub as string

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // Verify admin role server-side
    const { data: roleRow } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .eq('role', 'administrador')
      .maybeSingle()
    if (!roleRow) {
      return new Response(JSON.stringify({ error: 'Forbidden: admin required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const body = await req.json()
    const { password, reason, table, title } = body || {}

    if (!password || typeof password !== 'string') {
      return new Response(JSON.stringify({ error: 'Senha master é obrigatória' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    if (!reason || typeof reason !== 'string' || reason.trim().length < 10) {
      return new Response(JSON.stringify({ error: 'Motivo é obrigatório (mínimo 10 caracteres)' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    if (!table || !ALLOWED_TABLES.has(table)) {
      return new Response(JSON.stringify({ error: 'Tabela inválida' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Fetch master_password_hash and verify with bcrypt server-side
    const { data: config } = await admin
      .from('microsoft_365_settings')
      .select('master_password_hash')
      .maybeSingle()

    const hash = config?.master_password_hash
    if (!hash || typeof hash !== 'string' || hash.length < 10) {
      return new Response(JSON.stringify({ error: 'Senha master não configurada. Configure-a antes de executar exclusões.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    let ok = false
    if (hash.startsWith('$2a$') || hash.startsWith('$2b$') || hash.startsWith('$2y$')) {
      try {
        ok = await bcrypt.compare(password, hash)
      } catch {
        ok = false
      }
    } else {
      // Backwards-compat fallback: legacy plaintext. Use constant-time compare.
      ok = password.length === hash.length &&
        password.split('').reduce((acc, ch, i) => acc + (ch === hash[i] ? 0 : 1), 0) === 0
    }

    if (!ok) {
      return new Response(JSON.stringify({ error: 'Senha master incorreta.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Perform deletion server-side
    const { error: delError } = await admin.from(table).delete().not('id', 'is', null)
    if (delError) {
      return new Response(JSON.stringify({ error: delError.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    await admin.from('system_audit_logs').insert({
      action: 'delete_menu_data',
      entity_type: table,
      details: { reason, menu: title },
      authorized_by_master: true,
      deletion_reason: reason,
    })

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })
  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    })
  }
})
