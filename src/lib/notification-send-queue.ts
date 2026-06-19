/**
 * Fila de envio de notificações no cliente.
 *
 * Permite que envios (teste e reais) sejam disparados sem bloquear a UI:
 * - `enqueue` retorna imediatamente e processa em background.
 * - O status (`queued` → `sending` → `sent` | `failed`) pode ser
 *   acompanhado por qualquer componente via `useNotificationSendQueue`.
 *
 * Não é uma fila persistente — o backend já tem sua própria fila (pgmq).
 * Esta camada serve apenas para feedback de UI e acompanhamento.
 */
import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";

export type SendStatus = "queued" | "sending" | "sent" | "failed";

export interface SendJob {
  id: string;
  kind: "test" | "real";
  templateId: string;
  templateName: string;
  recipient: string;
  subject: string;
  status: SendStatus;
  error?: string;
  enqueuedAt: number;
  finishedAt?: number;
  metadata?: Record<string, any>;
}

export interface EnqueueInput {
  kind: "test" | "real";
  templateId: string;
  templateName: string;
  recipient: string;
  subject: string;
  html: string;
  context?: string;
  metadata?: Record<string, any>;
}

const MAX_JOBS = 50;
let jobs: SendJob[] = [];
const listeners = new Set<() => void>();

function emit() {
  // Mantém apenas os últimos N para evitar crescimento ilimitado.
  if (jobs.length > MAX_JOBS) jobs = jobs.slice(-MAX_JOBS);
  jobs = [...jobs];
  listeners.forEach((l) => l());
}

function update(id: string, patch: Partial<SendJob>) {
  const idx = jobs.findIndex((j) => j.id === id);
  if (idx === -1) return;
  jobs[idx] = { ...jobs[idx], ...patch };
  emit();
}

async function process(job: SendJob, input: EnqueueInput) {
  update(job.id, { status: "sending" });
  try {
    const idemKey = `notif_${input.kind}:${input.templateId}:${job.id}`;
    const { data, error } = await supabase.rpc("enqueue_email" as any, {
      message: {
        to: input.recipient,
        subject: input.kind === "test" ? `[TESTE] ${input.subject}` : input.subject,
        html: input.html,
        context: input.context || `${input.kind}_${input.templateId}`,
        label: input.context || `${input.kind}_${input.templateId}`,
        idempotency_key: idemKey,
        metadata: {
          source: "notification_send_queue",
          template_id: input.templateId,
          kind: input.kind,
          ...(input.metadata || {}),
        },
      },
    } as any);
    if (error) throw error;
    const ok = (data as any)?.success !== false;
    if (!ok) throw new Error((data as any)?.error || "Falha ao enfileirar no backend");
    update(job.id, { status: "sent", finishedAt: Date.now() });
  } catch (e: any) {
    update(job.id, { status: "failed", finishedAt: Date.now(), error: e?.message || String(e) });
  }
}

export function enqueueNotificationSend(input: EnqueueInput): SendJob {
  const job: SendJob = {
    id: (crypto as any)?.randomUUID?.() || `${Date.now()}-${Math.random()}`,
    kind: input.kind,
    templateId: input.templateId,
    templateName: input.templateName,
    recipient: input.recipient,
    subject: input.subject,
    status: "queued",
    enqueuedAt: Date.now(),
    metadata: input.metadata,
  };
  jobs.push(job);
  emit();
  // Dispara sem bloquear quem chamou.
  queueMicrotask(() => process(job, input));
  return job;
}

export function clearFinishedJobs() {
  jobs = jobs.filter((j) => j.status === "queued" || j.status === "sending");
  emit();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
function getSnapshot() {
  return jobs;
}

export function useNotificationSendQueue(): SendJob[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
