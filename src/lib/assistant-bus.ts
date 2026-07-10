/**
 * Barramento de eventos do Assistente Virtual (mascote).
 *
 * Outras partes do app publicam eventos ("chamado criado", "resposta enviada",
 * "falha ao salvar" etc.) e o mascote reage exibindo uma frase contextual com
 * a expressão facial adequada ao tom (dica/aviso/sucesso/erro).
 *
 * Além do `emit` manual, exportamos `installToastBridge()` que faz um patch
 * único no `toast` do sonner para transformar todos os toasts do sistema
 * (success/error/warning/info/message) em reações do mascote — sem precisar
 * alterar cada tela.
 */

export type AssistantTone = "success" | "error" | "warning" | "info" | "tip";

export interface AssistantEvent {
  tone: AssistantTone;
  message: string;
  followUp?: string; // pergunta/oferta de ajuda opcional
}

type Listener = (event: AssistantEvent) => void;

const listeners = new Set<Listener>();

export const assistantBus = {
  emit(event: AssistantEvent) {
    listeners.forEach((l) => {
      try { l(event); } catch { /* noop */ }
    });
  },
  subscribe(l: Listener) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

/**
 * Sugere follow-up com base no tom + mensagem original.
 * Mantido curto e humano, não infantil.
 */
export function suggestFollowUp(tone: AssistantTone, msg: string): string | undefined {
  const t = msg.toLowerCase();
  if (tone === "error") {
    if (/rede|conex|timeout|offline/.test(t)) return "Quer que eu tente novamente em instantes?";
    if (/permiss|acesso|autoriz/.test(t)) return "Posso te mostrar quem libera esse acesso?";
    return "Quer que eu te ajude a resolver isso?";
  }
  if (tone === "warning") return "Posso te explicar o que isso significa?";
  if (tone === "success") {
    if (/chamado|ticket/.test(t)) return "Quer acompanhar o andamento agora?";
    if (/salv|atualiz/.test(t)) return "Precisa fazer mais alguma alteração?";
    return undefined;
  }
  return undefined;
}

/**
 * Faz o mascote reagir a qualquer toast do sonner exibido no sistema.
 * Aplicar apenas uma vez (guardado por flag).
 */
let bridged = false;
export async function installToastBridge() {
  if (bridged || typeof window === "undefined") return;
  bridged = true;
  const mod = await import("sonner");
  const t: any = mod.toast;
  const wrap = (key: "success" | "error" | "warning" | "info" | "message", tone: AssistantTone) => {
    const original = t[key]?.bind(t);
    if (typeof original !== "function") return;
    t[key] = (message: any, opts?: any) => {
      const text = typeof message === "string" ? message : (opts?.description ?? "");
      if (text) {
        assistantBus.emit({
          tone,
          message: String(text).slice(0, 200),
          followUp: suggestFollowUp(tone, String(text)),
        });
      }
      return original(message, opts);
    };
  };
  wrap("success", "success");
  wrap("error", "error");
  wrap("warning", "warning");
  wrap("info", "info");
  wrap("message", "tip");
}
