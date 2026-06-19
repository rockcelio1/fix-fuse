/**
 * Fila persistente de envios de notificações.
 *
 * Cada envio (teste ou real) é gravado em `notification_send_jobs` com seu
 * status, variáveis renderizadas, erro completo e referência ao template.
 * O status é atualizado em tempo real via Realtime do Postgres, então o
 * painel reflete o estado mesmo após recarregar a página.
 *
 * Funções públicas:
 *   - enqueueNotificationSend(input)  → cria o job + processa em background
 *   - retryNotificationSend(jobId)    → reenfileira (novo job ligado ao original)
 *   - cancelNotificationSend(jobId)   → marca como cancelado (queued | failed)
 */
import { supabase } from "@/integrations/supabase/client";

export type SendStatus = "queued" | "sending" | "sent" | "failed" | "cancelled";

export interface SendJob {
  id: string;
  template_id: string | null;
  template_event_key: string | null;
  template_name: string | null;
  kind: "test" | "real";
  recipient_email: string;
  subject: string | null;
  html: string | null;
  rendered_variables: Record<string, string>;
  context: string | null;
  scenario_id: string | null;
  status: SendStatus;
  error_message: string | null;
  email_log_id: string | null;
  retry_of: string | null;
  retry_count: number;
  metadata: Record<string, any>;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface EnqueueInput {
  kind: "test" | "real";
  templateId: string;
  templateEventKey: string;
  templateName: string;
  recipient: string;
  subject: string;
  html: string;
  renderedVariables?: Record<string, string>;
  scenarioId?: string | null;
  context?: string;
  metadata?: Record<string, any>;
}

const TABLE = "notification_send_jobs" as const;

async function patchJob(id: string, patch: Partial<SendJob>) {
  await supabase.from(TABLE as any).update(patch as any).eq("id", id);
}

/** Dispara o envio real via RPC `enqueue_email`. Não bloqueia o chamador. */
async function processJob(jobId: string, input: EnqueueInput) {
  await patchJob(jobId, { status: "sending", started_at: new Date().toISOString() });
  try {
    // Verifica se foi cancelado antes mesmo de começar.
    const { data: current } = await supabase.from(TABLE as any).select("status").eq("id", jobId).maybeSingle();
    if ((current as any)?.status === "cancelled") return;

    const idemKey = `notif_${input.kind}:${input.templateId}:${jobId}`;
    const { data, error } = await supabase.rpc("enqueue_email" as any, {
      message: {
        to: input.recipient,
        subject: input.kind === "test" ? `[TESTE] ${input.subject}` : input.subject,
        html: input.html,
        context: input.context || `${input.kind}_${input.templateId}`,
        label: input.context || `${input.kind}_${input.templateId}`,
        idempotency_key: idemKey,
        metadata: {
          source: "notification_send_jobs",
          template_id: input.templateId,
          template_event_key: input.templateEventKey,
          job_id: jobId,
          kind: input.kind,
          ...(input.metadata || {}),
        },
      },
    } as any);
    if (error) throw error;
    const ok = (data as any)?.success !== false;
    if (!ok) throw new Error((data as any)?.error || "Falha ao enfileirar no backend");
    await patchJob(jobId, {
      status: "sent",
      finished_at: new Date().toISOString(),
      email_log_id: (data as any)?.log_id ?? null,
    });
  } catch (e: any) {
    await patchJob(jobId, {
      status: "failed",
      finished_at: new Date().toISOString(),
      error_message: e?.message || String(e),
    });
  }
}

export async function enqueueNotificationSend(input: EnqueueInput): Promise<SendJob | null> {
  const { data: { user } } = await supabase.auth.getUser();
  const payload = {
    template_id: input.templateId,
    template_event_key: input.templateEventKey,
    template_name: input.templateName,
    kind: input.kind,
    recipient_email: input.recipient,
    subject: input.subject,
    html: input.html,
    rendered_variables: input.renderedVariables || {},
    context: input.context || `${input.kind}_${input.templateId}`,
    scenario_id: input.scenarioId ?? null,
    metadata: input.metadata || {},
    created_by: user?.id ?? null,
    status: "queued",
  };
  const { data, error } = await supabase.from(TABLE as any).insert(payload as any).select().single();
  if (error) {
    console.error("Falha ao registrar envio:", error);
    return null;
  }
  const job = data as unknown as SendJob;
  // Processamento em segundo plano — não bloqueia a UI.
  queueMicrotask(() => processJob(job.id, input));
  return job;
}

/**
 * Cria um novo job a partir de um existente (retry), preservando todos os
 * dados originais e mantendo a referência via `retry_of`.
 */
export async function retryNotificationSend(jobId: string): Promise<SendJob | null> {
  const { data, error } = await supabase.from(TABLE as any).select("*").eq("id", jobId).maybeSingle();
  if (error || !data) return null;
  const src = data as unknown as SendJob;
  const { data: { user } } = await supabase.auth.getUser();
  const newJob = {
    template_id: src.template_id,
    template_event_key: src.template_event_key,
    template_name: src.template_name,
    kind: src.kind,
    recipient_email: src.recipient_email,
    subject: src.subject,
    html: src.html,
    rendered_variables: src.rendered_variables || {},
    context: src.context,
    scenario_id: src.scenario_id,
    metadata: { ...(src.metadata || {}), retried_from: src.id },
    created_by: user?.id ?? null,
    retry_of: src.id,
    retry_count: (src.retry_count || 0) + 1,
    status: "queued",
  };
  const { data: inserted, error: insErr } = await supabase.from(TABLE as any).insert(newJob as any).select().single();
  if (insErr || !inserted) return null;
  const job = inserted as unknown as SendJob;
  queueMicrotask(() =>
    processJob(job.id, {
      kind: src.kind,
      templateId: src.template_id || "",
      templateEventKey: src.template_event_key || "",
      templateName: src.template_name || "",
      recipient: src.recipient_email,
      subject: src.subject || "",
      html: src.html || "",
      renderedVariables: src.rendered_variables || {},
      context: src.context || undefined,
      metadata: { retried_from: src.id },
    }),
  );
  return job;
}

/** Cancela um job que ainda não saiu da fila ou que falhou. */
export async function cancelNotificationSend(jobId: string): Promise<boolean> {
  const { error } = await supabase
    .from(TABLE as any)
    .update({ status: "cancelled", finished_at: new Date().toISOString() } as any)
    .eq("id", jobId)
    .in("status", ["queued", "failed"]);
  return !error;
}

/** Busca uma página recente de jobs (filtro opcional por template). */
export async function fetchRecentJobs(opts: { templateId?: string; limit?: number } = {}): Promise<SendJob[]> {
  let q = supabase.from(TABLE as any).select("*").order("created_at", { ascending: false }).limit(opts.limit ?? 100);
  if (opts.templateId) q = q.eq("template_id", opts.templateId);
  const { data } = await q;
  return ((data as any[]) || []) as SendJob[];
}
