import { useNavigate } from "react-router-dom";
import { useEffect, useState, useMemo, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { isValidDDD } from "@/lib/br-ddd";
import { DDDSelect } from "@/components/forms/DDDSelect";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { ArrowLeft, Bot, Sparkles, AlertCircle, RefreshCw, Users, Paperclip, X as XIcon, FileText, Save, Loader2, Trash2, History, Download, Upload, Edit } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useCurrentUser } from "@/hooks/use-current-user";
import { TicketAIConsultant } from "@/components/tickets/TicketAIConsultant";
import { motion, AnimatePresence } from "framer-motion";
import { useFormDraft } from "@/hooks/use-persistence";
import { handleError, toUserMessage } from "@/lib/errors";
import { showSystemMessage } from "@/lib/system-messages";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import { useAiCategorySuggestion } from "@/hooks/use-ai-category-suggestion";
import { logAiCategoryEvent } from "@/lib/ai-category-audit";
import { Badge } from "@/components/ui/badge";
import { useLiveAutosave, clearLiveAutosave } from "@/hooks/use-live-autosave";
import { useAttachmentsAutosave } from "@/hooks/use-attachments-autosave";
import { UrgencySelector } from "@/components/sla/UrgencySelector";
import { useSlaConfig } from "@/hooks/use-sla-config";
import { classifyUrgencyWithAI, logSlaEvent, type AiUrgencySuggestion, type UrgencyKey } from "@/services/slaService";
import { DraftStatusBadge } from "@/components/ui/draft-status";
import { SubmissionStatusBadge, type SubmissionStatus } from "@/components/ui/submission-status";
import { NewTicketWarningDialog } from "@/components/tickets/NewTicketWarningDialog";
import {
  getFieldFeedbackClasses,
  FieldFeedbackBadge,
  usePrefersReducedMotion,
  type FieldFeedbackState,
} from "@/components/ui/field-feedback";
import { TitleTemplateCombobox } from "@/components/tickets/TitleTemplateCombobox";
import { TemplatePreviewDialog } from "@/components/tickets/TemplatePreviewDialog";
import type { TicketTemplate } from "@/lib/ticket-templates";
import { TRAINING_REQUEST_DESCRIPTION } from "@/lib/ticket-templates";

const TRAINING_REQUEST_TEMPLATE = `Solicito a abertura de chamado para realização de treinamento introdutório de TI para orientar o usuário sobre o uso correto, seguro e responsável dos recursos tecnológicos da FACOM e FACOM Vale.

O treinamento deverá abordar os seguintes pontos:

Acesso à rede corporativa da FACOM e FACOM Vale, explicando a forma correta de login, autenticação e utilização dos recursos disponíveis. Orientar também sobre o acesso aos servidores de arquivos, compartilhamentos de rede, pastas departamentais e permissões de acesso, demonstrando onde os documentos devem ser salvos e quais locais não devem ser utilizados para armazenamento de dados corporativos.

Deverá ser explicado o procedimento correto para salvar arquivos no servidor, evitando o uso da área de trabalho, pasta downloads ou armazenamento local do computador para documentos importantes da empresa. O usuário deve ser orientado que os arquivos corporativos devem permanecer nos locais definidos pela TI, garantindo segurança, backup e disponibilidade das informações.

Incluir orientações sobre impressão, seleção correta de impressoras, uso consciente de papel e toner, impressão colorida quando autorizada, tratamento de filas travadas e como solicitar suporte em caso de erro.

Também deverá ser abordado o acesso à internet, incluindo boas práticas de navegação, sites permitidos e não permitidos, riscos de acessar páginas desconhecidas, downloads não autorizados, uso de e-mail, links suspeitos, anexos, golpes, vírus e demais ameaças digitais.

O treinamento deve incluir o uso do sistema de chamados, explicando como abrir uma solicitação corretamente, informar o problema com clareza, anexar prints quando necessário, acompanhar o andamento do chamado e aguardar o atendimento da equipe de TI.

Deverão ser reforçadas as políticas de segurança, incluindo:

- Não compartilhar senha com outros usuários;
- Não utilizar login de terceiros;
- Bloquear o computador ao se ausentar;
- Não instalar programas sem autorização da TI;
- Não conectar pendrives ou dispositivos externos sem orientação;
- Não acessar pastas, arquivos ou sistemas sem autorização;
- Não excluir, mover ou alterar arquivos de pastas compartilhadas sem certeza da finalidade;
- Comunicar imediatamente a TI em caso de exclusão acidental de arquivo ou pasta;
- Informar imediatamente qualquer comportamento estranho no computador, suspeita de vírus, e-mail suspeito ou falha de acesso.

Também deverá ser orientado o que o usuário pode e não pode acessar dentro da rede da FACOM, respeitando os limites de permissão, confidencialidade das informações, setores da empresa e regras internas de segurança da informação.

O objetivo do treinamento é garantir que o usuário compreenda como utilizar os recursos de TI da empresa de forma correta, segura e padronizada, reduzindo riscos de perda de dados, falhas operacionais, acessos indevidos e problemas de segurança na rede corporativa.`;


const tenWordsValidator = (val: string) => {
  if (!val) return false;
  const words = val.trim().split(/\s+/).filter((w) => w.length > 0);
  return words.length >= 10;
};

const ticketSchema = z.object({
  title: z.string().min(3, "Título deve ter pelo menos 3 caracteres"),
  problem_description: z
    .string()
    .refine(tenWordsValidator, "Informe pelo menos 10 palavras descrevendo o problema"),
  category_id: z.string({ required_error: "Selecione uma categoria" }).min(1, "Selecione uma categoria"),
  subcategory_id: z.string({ required_error: "Selecione uma subcategoria" }).min(1, "Selecione uma subcategoria"),
  urgency: z.enum(["baixa", "media", "alta", "critica"], { required_error: "Selecione a urgência" }),
  impact: z.enum(["baixo", "medio", "alto"], { required_error: "Selecione o impacto" }),
  location: z.string().trim().min(2, "Informe a localização (sala / setor)"),
  full_name: z
    .string()
    .trim()
    .min(3, "Informe o nome completo (nome e sobrenome)")
    .refine(
      (v) => v.trim().split(/\s+/).filter((w) => w.length >= 2).length >= 2,
      "Informe pelo menos nome e sobrenome",
    ),
  job_title: z.string().trim().min(2, "Informe o cargo exercido"),
  ddd: z
    .string()
    .regex(/^\d{2}$/, "DDD deve ter 2 dígitos")
    .refine((v) => isValidDDD(v), "DDD inválido para o Brasil"),
  phone: z
    .string()
    .regex(/^\d{5}-\d{4}$/, "Telefone deve estar no padrão xxxxx-xxxx")
    .refine((v) => {
      const digits = v.replace(/\D/g, "");
      // celular começa com 9; fixo 8 dígitos não permitido aqui (mantém 9 dígitos)
      return digits.length === 9 && digits[0] === "9";
    }, "Número de celular inválido (deve começar com 9 e ter 9 dígitos)"),


  patrimony: z
    .string()
    .regex(
      /^\d{6}$/,
      "São necessários 6 algarismos do número do patrimônio, incluindo os zeros",
    ),
  location_unit: z.enum(["vale", "sede"], { required_error: "Selecione onde você está alocado: Vale ou Sede" }),
  contract_name: z.string().trim().optional(),
}).superRefine((data, ctx) => {
  // Quando a unidade for "Vale", o usuário deve escolher CANTEIRO CENTRAL ou CONTRATO VALE.
  if (data.location_unit === "vale") {
    if (!data.location || !["CANTEIRO CENTRAL", "CONTRATO VALE"].includes(data.location)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["location"],
        message: "Selecione CANTEIRO CENTRAL ou CONTRATO VALE",
      });
    }
    if (data.location === "CONTRATO VALE") {
      const name = (data.contract_name || "").trim();
      if (name.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["contract_name"],
          message: "Informe o nome do contrato (mínimo 2 caracteres)",
        });
      }
    }
  }
});

// Normaliza telefone removendo qualquer caractere não numérico.
// Retorna apenas os dígitos concatenados (DDD + número), ex.: "27999220732".
export function normalizePhoneDigits(ddd: string | null | undefined, local: string | null | undefined): string {
  const d = (ddd || "").replace(/\D/g, "");
  const l = (local || "").replace(/\D/g, "");
  return `${d}${l}`;
}

function splitStoredPhone(stored: string | null | undefined): { ddd: string; local: string } {
  const digits = (stored || "").replace(/\D/g, "");
  if (digits.length >= 11) {
    return { ddd: digits.slice(-11, -9), local: digits.slice(-9) };
  }
  if (digits.length === 10) {
    return { ddd: digits.slice(0, 2), local: digits.slice(2) };
  }
  return { ddd: "", local: digits.slice(0, 9) };
}

type TicketFormValues = z.infer<typeof ticketSchema>;

// Formata o telefone no padrão xxxxx-xxxx automaticamente
function formatLocalPhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 9);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

// Mantém somente dígitos, máx. 6
function formatPatrimony(value: string) {
  return value.replace(/\D/g, "").slice(0, 6);
}

// Classe que pisca em vermelho quando há erro (borda mais grossa)
const errorRing =
  "border-2 border-destructive ring-4 ring-destructive/40 animate-pulse focus-visible:ring-destructive";

// Seta vermelha apontando para o campo com erro
const ErrorArrow = ({ show }: { show: boolean }) => {
  if (!show) return null;
  return (
    <div
      className="pointer-events-none absolute right-1 top-8 hidden md:flex items-center gap-1 animate-pulse"
      aria-hidden="true"
    >
      <ArrowLeft className="h-7 w-7 text-destructive drop-shadow" strokeWidth={4} />
      <span className="text-[10px] font-black uppercase tracking-widest text-destructive">
        Preencha
      </span>
    </div>
  );
};

export default function NewTicketPage() {
  const navigate = useNavigate();
  const { user, refresh: refreshCurrentUser } = useCurrentUser();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(true);
  const [showAIPrompt, setShowAIPrompt] = useState(false);
  const { draft, saveDraft, discardDraft, isSaving, lastSaved, saveError } = useFormDraft<Partial<TicketFormValues>>(
    "new_ticket",
    {},
    user?.id
  );
  const [showDraftDialog, setShowDraftDialog] = useState(false);
  const [recentTitles, setRecentTitles] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingValues, setPendingValues] = useState<TicketFormValues | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [hasPendingEvaluation, setHasPendingEvaluation] = useState(false);
  const [lastClosedTicketId, setLastClosedTicketId] = useState<string | null>(null);
  const clientRequestIdRef = useRef<string | null>(null);
  const [pendingSubcategoryId, setPendingSubcategoryId] = useState<string | null>(null);
  const [subcategoryOpen, setSubcategoryOpen] = useState(false);
  const [pulseSubcategory, setPulseSubcategory] = useState(false);
  const [pulseCategory, setPulseCategory] = useState(false);
  const [mismatchDialog, setMismatchDialog] = useState<{
    open: boolean;
    suggestedCategoryName?: string;
    suggestedSubcategoryName?: string;
    chosenCategoryName?: string;
    chosenSubcategoryName?: string;
    categoryWrong?: boolean;
    subcategoryWrong?: boolean;
  }>({ open: false });
  const mismatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [autoSaveTimer, setAutoSaveTimer] = useState<number | null>(null);
  const [showDraftsList, setShowDraftsList] = useState(false);
  const [selectedDraftId, setSelectedDraftId] = useState<string | undefined>();
  const [isRenaming, setIsRenaming] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [aiManualCategory, setAiManualCategory] = useState(false);
  const [aiManualSubcategory, setAiManualSubcategory] = useState(false);
  const [aiAppliedCategoryId, setAiAppliedCategoryId] = useState<string | null>(null);
  const [aiAppliedSubcategoryId, setAiAppliedSubcategoryId] = useState<string | null>(null);

  const { data: dbDrafts, refetch: refetchDrafts } = useQuery({
    queryKey: ["db_drafts", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("ticket_drafts" as any)
        .select("*")
        .order("last_modified", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user
  });

  const { data: draftLogs } = useQuery({
    queryKey: ["draft_logs", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("ticket_draft_logs" as any)
        .select("*")
        .limit(5)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user
  });


  useEffect(() => {
    if (!user) return;
    const checkPendingEvaluations = async () => {
      const { data: flagData } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "VITE_REQUIRE_RATING_BEFORE_NEW_TICKET")
        .maybeSingle();
      
      const isEnabled = flagData ? (flagData.value as any) === "true" || (flagData.value as any) === true : true;
      if (!isEnabled) {
        setHasPendingEvaluation(false);
        return;
      }

      // Considera "pendente" apenas chamados resolvidos/fechados SEM linha em
      // ticket_evaluations. A coluna tickets.rating pode não ser atualizada
      // após o submit, então usar a tabela de avaliações como fonte da verdade.
      const { data: closedTickets, error } = await supabase
        .from("tickets")
        .select("id, ticket_number, ticket_evaluations(id)")
        .eq("user_id", user.id)
        .in("status", ["resolvido", "fechado"])
        .order("resolved_at", { ascending: false });

      const firstPending = !error && closedTickets
        ? closedTickets.find((t: any) => !t.ticket_evaluations || t.ticket_evaluations.length === 0)
        : null;

      if (firstPending) {
        setHasPendingEvaluation(true);
        setLastClosedTicketId(firstPending.id);
        (window as any)._pendingTicketNumber = firstPending.ticket_number;
      } else {
        setHasPendingEvaluation(false);
        setLastClosedTicketId(null);
        (window as any)._pendingTicketNumber = undefined;
      }
    };

    checkPendingEvaluations();

    // Re-checa quando a tab volta ao foco (ex.: usuário avalia em outra aba)
    const onFocus = () => checkPendingEvaluations();
    window.addEventListener("focus", onFocus);

    // Realtime: qualquer nova avaliação re-dispara a checagem
    const channel = supabase
      .channel("pending-eval-watch-" + user.id)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "ticket_evaluations", filter: `user_id=eq.${user.id}` },
        () => checkPendingEvaluations()
      )
      .subscribe();

    return () => {
      window.removeEventListener("focus", onFocus);
      supabase.removeChannel(channel);
    };

  }, [user]);

  // Foca o próximo campo do formulário automaticamente
  const focusNext = (id: string, delay = 50) => {
    setTimeout(() => {
      const el = document.getElementById(id) as HTMLElement | null;
      if (!el) return;
      el.focus();
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        try { (el as HTMLInputElement).select?.(); } catch {}
      }
    }, delay);
  };

  const handleSaveRequesterProfile = async () => {
    if (!user) return;
    const v = form.getValues();
    // Valida campos do solicitante antes de salvar
    const valid = await form.trigger(["full_name", "job_title", "ddd", "phone", "patrimony", "location_unit"]);
    if (!valid) {
      toast.error("Erro na validação", {
        description: "Corrija os campos do solicitante destacados antes de salvar."
      });
      return;
    }
    
    setSavingProfile(true);
    const payload = {
      p_full_name: v.full_name.trim(),
      p_job_title: v.job_title.trim(),
      p_phone: v.phone ? normalizePhoneDigits(v.ddd || "27", v.phone) : null,
      p_patrimony: v.patrimony,
      p_location_unit: v.location_unit,
    };

    try {
      const { data, error } = await supabase
        .rpc("update_own_requester_profile" as any, payload as any);

      if (error) {
        await supabase.rpc('log_profile_error', {
          p_user_id: user.id,
          p_error: error.message,
          p_payload: payload,
        });
        handleError(error, {
          context: "tickets.new.save_profile",
          fallbackMessage: `Erro, dados não foram salvos. ${toUserMessage(error)}`,
        });
        return;
      }

      const profile = Array.isArray(data) ? data[0] : data;
      if (profile) {
        const storedPhone = String((profile as any).phone || "");
        const parsedPhone = splitStoredPhone(storedPhone);
        form.reset({
          ...form.getValues(),
          full_name: (profile as any).full_name || v.full_name,
          job_title: (profile as any).job_title || v.job_title,
          ddd: parsedPhone.ddd || v.ddd || "27",
          phone: parsedPhone.local ? formatLocalPhone(parsedPhone.local) : v.phone,
          patrimony: (profile as any).patrimony || v.patrimony,
          location_unit: ((profile as any).location_unit || v.location_unit) as any,
        });
      }
      await refreshCurrentUser();

      toast.success("Dados salvos com sucesso!", {
        description: "Suas informações foram salvas no perfil para os próximos chamados.",
      });
      focusNext("field-title", 100);
    } catch (err) {
      handleError(err, {
        context: "tickets.new.save_profile_exception",
        fallbackMessage: `Erro, dados não foram salvos. ${toUserMessage(err)}`,
      });
    } finally {
      setSavingProfile(false);
    }
  };



  const form = useForm<TicketFormValues>({
    resolver: zodResolver(ticketSchema),
    mode: "onChange",
    defaultValues: {
      title: "",
      problem_description: "",
      urgency: "baixa",
      impact: "medio",
      location: "",
      full_name: "",
      job_title: "",
      ddd: "27",
      phone: "",

      patrimony: "",
      location_unit: undefined as any,
      contract_name: "",
    },
  });

  const { formState } = form;
  const errors = formState.errors;

  // Carrega perfil persistido (cargo, telefone, patrimônio, unidade e últimos títulos)
  useEffect(() => {
    if (!user?.id) return;

    // Função para atualizar os dados do formulário com as informações do perfil.
    // `merge=true` é usado somente no carregamento inicial: preenche apenas campos vazios.
    // Em atualizações em tempo real, NÃO sobrescrevemos o que o usuário já digitou/salvou.
    const updateFormWithProfile = (profileData: any, merge = true) => {
      if (!profileData) return;
      setRecentTitles(Array.isArray(profileData.last_ticket_titles) ? profileData.last_ticket_titles : []);
      if (!merge) return;
      const cur = form.getValues();
      const parsedPhone = splitStoredPhone(profileData.phone);
      form.reset({
        ...cur,
        full_name: cur.full_name || profileData.full_name || "",
        job_title: cur.job_title || profileData.job_title || "",
        ddd: cur.ddd || parsedPhone.ddd || "27",
        phone: cur.phone || (parsedPhone.local ? formatLocalPhone(parsedPhone.local) : ""),
        patrimony: cur.patrimony || profileData.patrimony || "",
        location_unit: (cur.location_unit || (profileData.location_unit as any) || undefined) as any,
      });
    };


    // Busca inicial
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, job_title, phone, patrimony, location_unit, last_ticket_titles")
        .eq("id", user.id)
        .maybeSingle();
      updateFormWithProfile(data);
    })();

    // Inscrição em tempo real para atualizações imediatas quando o menu de dados pré-preenchidos for alterado
    const channel = supabase
      .channel(`profile-updates-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${user.id}`
        },
        (payload) => {
          console.log('Dados pré-preenchidos atualizados em tempo real:', payload.new);
          // Apenas atualiza os títulos recentes; não sobrescreve campos do formulário
          // para evitar reverter o que o usuário acabou de salvar/editar.
          updateFormWithProfile(payload.new, false);
        }

      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (draft && Object.keys(draft).length > 0 && !showForm) {
      // Redirecionamento automático para o rascunho se houver dados
      handleRestoreDraft();
      showSystemMessage({
        title: "Rascunho Recuperado",
        description: "Seu trabalho anterior foi restaurado automaticamente para evitar perda de dados.",
        type: "info",
        animation: "curtain"
      });
    }
  }, []);

  // Removed interval-based auto-save per user request. 
  // Drafts will only be saved when explicitly triggered or on page exit/crash.
  useEffect(() => {
    if (!showForm) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const values = form.getValues();
      const problemDescription = values.problem_description?.trim();
      
      // Only save draft if problem description is filled
      if (problemDescription && problemDescription.length > 0) {
        localStorage.setItem("draft_new_ticket", JSON.stringify(values));
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [showForm, form]);

  const handleManualSave = async () => {
    const values = form.getValues();
    const problemDescription = values.problem_description?.trim();

    if (!problemDescription || problemDescription.length === 0) {
      toast.error("O campo 'Relate o problema' deve estar preenchido para salvar um rascunho.");
      return;
    }

    const confirmSave = window.confirm("Deseja salvar este chamado como rascunho?");
    if (!confirmSave) return;

    const currentTitle = values.title || "Rascunho manual";
    await saveDraft(values as Partial<TicketFormValues>, currentTitle, selectedDraftId);
    refetchDrafts();
    showSystemMessage({
      title: "Rascunho Salvo",
      description: "Seu rascunho foi salvo com sucesso.",
      type: "success"
    });
  };

  // Toast para erros de salvamento
  useEffect(() => {
    if (saveError) {
      showSystemMessage({
        title: "Erro de Salvamento",
        description: saveError,
        type: "error",
        animation: "cascade"
      });
    }
  }, [saveError]);

  const handleRestoreDraft = (targetDraft?: any) => {
    const dataToRestore = targetDraft ? targetDraft.data : draft;
    if (dataToRestore) {
      const currentValues = form.getValues();
      form.reset({ 
        ...currentValues, 
        ...dataToRestore 
      });
      if (targetDraft) {
        setSelectedDraftId(targetDraft.id);
      }
      setShowForm(true);
      setShowAIPrompt(false);
      
      showSystemMessage({
        title: "Rascunho Carregado",
        description: `O rascunho "${targetDraft?.name || 'local'}" foi aplicado com sucesso.`,
        type: "success"
      });
    }
    setShowDraftDialog(false);
    setShowDraftsList(false);
  };

  const handleExportDrafts = () => {
    if (!dbDrafts || dbDrafts.length === 0) {
      toast.error("Nenhum rascunho para exportar.");
      return;
    }
    const blob = new Blob([JSON.stringify(dbDrafts, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rascunhos_chamados_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Rascunhos exportados com sucesso!");
  };

  const handleRenameDraft = async (id: string) => {
    if (!newName.trim()) return;
    const { error } = await supabase
      .from("ticket_drafts" as any)
      .update({ name: newName.trim() })
      .eq("id", id);
    
    if (error) {
      toast.error("Erro ao renomear: " + error.message);
    } else {
      showSystemMessage({
        title: "Renomeado",
        description: "Rascunho renomeado com sucesso.",
        type: "info"
      });
      setIsRenaming(null);
      refetchDrafts();
    }
  };

  const handleDeleteDraft = async (id: string) => {
    if (!confirm("Tem certeza que deseja excluir este rascunho permanentemente?")) return;

    const { error } = await supabase
      .from("ticket_drafts" as any)
      .delete()
      .eq("id", id);
    
    if (error) {
      toast.error("Erro ao excluir: " + error.message);
    } else {
      showSystemMessage({
        title: "Excluído",
        description: "Rascunho removido com sucesso.",
        type: "warning"
      });
      if (selectedDraftId === id) {
        setSelectedDraftId(undefined);
      }
      refetchDrafts();
    }
  };

  const handleDiscardDraft = () => {
    if (!confirm("Isso limpará os dados atuais do formulário. Continuar?")) return;
    discardDraft(selectedDraftId);
    setShowDraftDialog(false);
    setSelectedDraftId(undefined);
    showSystemMessage({
      title: "Limpo",
      description: "Os dados atuais foram descartados.",
      type: "warning"
    });
    refetchDrafts();
  };

  const { data: allCategoriesAndSubs } = useQuery({
    queryKey: ["all_categories_and_subs"],
    queryFn: async () => {
      const [{ data: cats, error: errCats }, { data: subs, error: errSubs }] = await Promise.all([
        supabase.from("ticket_categories").select("*").eq("active", true).order("name"),
        supabase.from("ticket_subcategories").select("*").eq("active", true).order("name")
      ]);
      
      if (errCats) throw errCats;
      if (errSubs) throw errSubs;

      return {
        categories: cats || [],
        subcategories: subs || []
      };
    },
    staleTime: 1000 * 60 * 10, // 10 minutos
  });

  const categories = allCategoriesAndSubs?.categories;
  const selectedCategory = form.watch("category_id");
  
  const subcategories = useMemo(() => {
    if (!selectedCategory || !allCategoriesAndSubs) return [];
    return allCategoriesAndSubs.subcategories.filter(s => s.category_id === selectedCategory);
  }, [selectedCategory, allCategoriesAndSubs]);

  // Sugestão automática de categoria/subcategoria por IA com base no Título/Assunto.
  // Respeita escolha manual do usuário e tem fallback total (não bloqueia o formulário).
  const watchedTitle = form.watch("title") || "";
  const watchedProblem = form.watch("problem_description") || "";

  // Autosave em tempo real (cada keystroke) para não perder texto em
  // refresh / crash / atualização do sistema. Restaura no mount.
  // Isolado por usuário autenticado e por tela (scope), com expiração de 24h.
  const autosaveScope = "new_ticket";
  const autosaveUserId = user?.id ?? null;
  const autosaveOpts = { userId: autosaveUserId, scope: autosaveScope };
  const titleDraftStatus = useLiveAutosave<string>(
    "title",
    watchedTitle,
    (v) => form.setValue("title", v, { shouldDirty: true }),
    autosaveOpts,
  );
  const problemDraftStatus = useLiveAutosave<string>(
    "problem_description",
    watchedProblem,
    (v) => form.setValue("problem_description", v, { shouldDirty: true }),
    autosaveOpts,
  );
  const watchedCategoryForDraft = form.watch("category_id") || "";
  const watchedSubcategoryForDraft = form.watch("subcategory_id") || "";
  useLiveAutosave<string>(
    "category_id",
    watchedCategoryForDraft,
    (v) => form.setValue("category_id", v, { shouldDirty: true, shouldValidate: true }),
    autosaveOpts,
  );
  useLiveAutosave<string>(
    "subcategory_id",
    watchedSubcategoryForDraft,
    (v) => form.setValue("subcategory_id", v, { shouldDirty: true, shouldValidate: true }),
    autosaveOpts,
  );
  const attachmentsDraftStatus = useAttachmentsAutosave(
    attachments,
    setAttachments,
    autosaveOpts,
  );

  const handleDiscardLiveDraft = () => {
    clearLiveAutosave(
      autosaveScope,
      autosaveUserId,
      "title",
      "problem_description",
      "category_id",
      "subcategory_id",
      "attachments",
    );
    form.reset({
      ...form.getValues(),
      title: "",
      problem_description: "",
      category_id: "" as any,
      subcategory_id: "" as any,
    });
    setAttachments([]);
    toast.success("Rascunho descartado.");
  };

  const aiCategory = useAiCategorySuggestion({
    title: watchedTitle,
    description: watchedProblem,
    enabled: showForm,
  });

  // ---- SLA: configuração + sugestão de urgência por IA ----
  const sla = useSlaConfig();
  const [aiUrgency, setAiUrgency] = useState<AiUrgencySuggestion | null>(null);
  const [aiUrgencyLoading, setAiUrgencyLoading] = useState(false);
  const [urgencyUserOverridden, setUrgencyUserOverridden] = useState(false);
  const aiUrgencyEnabled =
    import.meta.env.VITE_ENABLE_AI_URGENCY_CLASSIFICATION !== "false" &&
    (sla.settings?.ai_classification_enabled ?? true);
  const minConfidence = sla.settings?.ai_min_confidence ?? 0.7;
  const popupEnabled =
    import.meta.env.VITE_ENABLE_SLA_URGENCY_POPUP !== "false" &&
    (sla.settings?.high_priority_popup_enabled ?? true);

  useEffect(() => {
    if (!aiUrgencyEnabled || urgencyUserOverridden) return;
    const text = `${watchedTitle} ${watchedProblem}`.trim();
    if (text.split(/\s+/).filter(Boolean).length < 6) return;

    const handle = setTimeout(async () => {
      setAiUrgencyLoading(true);
      try {
        const res = await classifyUrgencyWithAI({
          title: watchedTitle,
          description: watchedProblem,
        });
        setAiUrgency(res);
        if (res.success && res.urgency_key && res.confidence >= minConfidence && !urgencyUserOverridden) {
          form.setValue("urgency", res.urgency_key as UrgencyKey, { shouldDirty: true, shouldValidate: true });
          logSlaEvent({
            user_id: user?.id ?? null,
            event: "sla_urgency_ai_selected",
            new_urgency: res.urgency_key,
            source: "ai",
            ai_confidence: res.confidence,
            reason: res.reason,
          });
        } else if (res.success === false || (res.confidence ?? 0) < minConfidence) {
          logSlaEvent({
            user_id: user?.id ?? null,
            event: "sla_urgency_ai_low_confidence",
            source: "ai",
            ai_confidence: res.confidence,
            reason: res.reason,
          });
        }
      } finally {
        setAiUrgencyLoading(false);
      }
    }, 900);

    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedTitle, watchedProblem, aiUrgencyEnabled, minConfidence, urgencyUserOverridden]);


  // Estado padronizado de feedback (verde/laranja + ícone) para categoria e subcategoria
  const prefersReducedMotion = usePrefersReducedMotion();
  const watchedCategory = form.watch("category_id");
  const watchedSubcategory = form.watch("subcategory_id");
  const categoryFeedback: FieldFeedbackState =
    aiCategory.status === "loading"
      ? "loading"
      : aiCategory.status === "success" &&
        !!aiCategory.suggestion?.category_id &&
        !!watchedCategory
      ? watchedCategory === aiCategory.suggestion.category_id
        ? "match"
        : "mismatch"
      : "idle";
  const subcategoryFeedback: FieldFeedbackState =
    aiCategory.status === "loading"
      ? "loading"
      : aiCategory.status === "success" &&
        !!aiCategory.suggestion?.subcategory_id &&
        !!watchedSubcategory
      ? watchedSubcategory === aiCategory.suggestion.subcategory_id
        ? "match"
        : "mismatch"
      : "idle";

  useEffect(() => {
    const s = aiCategory.suggestion;
    if (aiCategory.status !== "success" || !s || !s.category_id) return;
    if (aiManualCategory) return;
    const currentCat = form.getValues("category_id");
    if (currentCat && currentCat !== aiAppliedCategoryId) return; // respeita seleção manual
    const catExists = allCategoriesAndSubs?.categories.some((c: any) => c.id === s.category_id);
    if (!catExists) return;
    if (currentCat !== s.category_id) {
      form.setValue("category_id", s.category_id, { shouldValidate: true });
      setAiAppliedCategoryId(s.category_id);
    }
    if (s.subcategory_id && !aiManualSubcategory) {
      const subOk = allCategoriesAndSubs?.subcategories.some(
        (x: any) => x.id === s.subcategory_id && x.category_id === s.category_id,
      );
      if (subOk) {
        const applySub = () => {
          const currentSub = form.getValues("subcategory_id");
          if (!currentSub || currentSub === aiAppliedSubcategoryId || currentSub !== s.subcategory_id) {
            form.setValue("subcategory_id", s.subcategory_id!, { shouldValidate: true });
            setAiAppliedSubcategoryId(s.subcategory_id!);
          }
        };
        // Aplica imediatamente e re-aplica no próximo frame para garantir
        // que o Select de subcategoria já tenha as opções filtradas pela
        // nova categoria — evita ser sobrescrito por re-render.
        applySub();
        requestAnimationFrame(applySub);
        setTimeout(applySub, 60);
      } else {
        console.warn("[ai-suggest] subcategoria inválida para categoria sugerida", s);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiCategory.status, aiCategory.suggestion, allCategoriesAndSubs]);

  // Audita cada sugestão recebida da IA (uma vez por sugestão única)
  const lastAuditKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const s = aiCategory.suggestion;
    if (!s || aiCategory.status === "loading") return;
    const key = `${s.category_id ?? ""}::${s.subcategory_id ?? ""}::${watchedTitle}`;
    if (lastAuditKeyRef.current === key) return;
    lastAuditKeyRef.current = key;
    logAiCategoryEvent({
      event: "suggested",
      userId: user?.id,
      titlePreview: watchedTitle,
      suggestedCategoryId: s.category_id,
      suggestedCategoryName: s.category_name,
      suggestedSubcategoryId: s.subcategory_id,
      suggestedSubcategoryName: s.subcategory_name,
      confidence: s.confidence,
      elapsedMs: aiCategory.elapsedMs,
      metadata: { status: aiCategory.status },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiCategory.suggestion, aiCategory.status]);


  const createTicketMutation = useMutation({
    mutationFn: async (values: TicketFormValues) => {
      if (!user) throw new Error("Usuário não autenticado");

      const phoneFull = normalizePhoneDigits(values.ddd || "27", values.phone);
      const contractLine =
        values.location === "CONTRATO VALE" && values.contract_name
          ? `\nNOME DO CONTRATO: ${values.contract_name.trim()}`
          : "";
      const description = `RELATO DO PROBLEMA:\n${values.problem_description}\n\nPATRIMÔNIO: ${values.patrimony}\nUNIDADE: ${values.location_unit === "vale" ? "Vale" : "Sede"}${contractLine}`;

      // Garante um client_request_id para esta tentativa de submissão
      if (!clientRequestIdRef.current) {
        clientRequestIdRef.current =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      }

      const { data, error } = await supabase.rpc("create_ticket_with_notification", {
        p_title: values.title,
        p_description: description,
        p_category_id: values.category_id,
        p_subcategory_id: values.subcategory_id,
        p_urgency: values.urgency,
        p_impact: values.impact,
        p_user_id: user.id,
        p_location: values.location || (values.location_unit === "vale" ? "Vale" : "Sede"),
        p_tried_solutions: "",
        p_requester_full_name: values.full_name,
        p_requester_job_title: values.job_title,
        p_requester_phone: phoneFull,
        p_client_request_id: clientRequestIdRef.current,
      });
      if (error) throw error;
      if ((data as any)?.deduplicated) {
        toast.info("Já havíamos registrado esse chamado — abrindo o existente.");
      }


      // Atualiza perfil com dados persistentes e últimos títulos
      const nextTitles = [
        values.title,
        ...recentTitles.filter((t) => t.toLowerCase() !== values.title.toLowerCase()),
      ].slice(0, 10);

      try {
        await supabase
          .from("profiles")
          .update({
            full_name: values.full_name,
            job_title: values.job_title,
            phone: phoneFull,
            patrimony: values.patrimony,
            location_unit: values.location_unit,
            last_ticket_titles: nextTitles,
          } as any)
          .eq("id", user.id);
      } catch (profileErr) {
        console.error("Falha ao atualizar perfil (não bloqueante):", profileErr);
      }

      // Upload de anexos (até 5 MB cada). Roteamento OneDrive vs bucket
      // padrão é decidido pelo fileStorageService (sem flags ligadas, sempre
      // vai para o bucket atual, comportamento inalterado).
      const ticketId = (data as any)?.id as string | undefined;
      if (ticketId && attachments.length) {
        const { tryUploadAttachment, STORAGE_FEATURES } = await import(
          "@/services/fileStorageService"
        );
        for (const file of attachments) {
          if (file.size > 5 * 1024 * 1024) continue;
          let routed: { provider: "system_default" | "onedrive"; fallbackReason?: string } = { provider: "system_default" };
          try {
            const r = await tryUploadAttachment({
              featureKey: STORAGE_FEATURES.ticketAttachment,
              file,
              ticketId,
            });
            routed = r as any;
          } catch (err) {
            console.error("[attachment] OneDrive failed, falling back", err);
          }
          if (routed.provider === "onedrive") continue; // edge function já registrou

          const safeName = file.name.replace(/[^\w.\-]+/g, "_");
          const path = `${ticketId}/${crypto.randomUUID()}-${safeName}`;
          const { error: upErr } = await supabase.storage
            .from("ticket-attachments")
            .upload(path, file, { contentType: file.type || "application/octet-stream" });
          if (upErr) {
            console.error("[attachment] upload falhou", upErr);
            continue;
          }
          await supabase.from("ticket_attachments").insert({
            ticket_id: ticketId,
            uploader_id: user.id,
            storage_path: path,
            file_name: file.name,
            file_size: file.size,
            mime_type: file.type || null,
            storage_provider: "system_default",
            storage_provider_requested: (routed as any).fallbackReason ? "onedrive" : "system_default",
            storage_provider_effective: "system_default",
            fallback_reason: (routed as any).fallbackReason ?? null,
          } as any);
        }
      }

      // O e-mail para o CPD e para o usuário já é enviado automaticamente via trigger no banco (handle_ticket_notification)
      // Não é necessário chamar appEmailService.send aqui no frontend para evitar redundância e erros de rede.

      return data;
    },
    onSuccess: (data: any) => {
      // Limpar rascunho se salvo com sucesso
      if (selectedDraftId) {
        discardDraft(selectedDraftId);
      }
      localStorage.removeItem("draft_new_ticket");
      
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-metrics"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });

      showSystemMessage({
        title: "Chamado Criado!",
        description: "Seu chamado foi registrado e nossa equipe técnica já foi notificada.",
        type: "success"
      });

      // Limpa o autosave (texto digitado letra a letra) APENAS após sucesso.
      // Em caso de erro de rede/validação o rascunho é preservado para retomada.
      clearLiveAutosave(
        autosaveScope,
        autosaveUserId,
        "title",
        "problem_description",
        "category_id",
        "subcategory_id",
        "attachments",
      );

      // Redireciona com um pequeno delay para que o usuário veja a notificação de sucesso
      setTimeout(() => navigate("/chamados"), 1500);
    },
    onError: (err: any) => {
      console.error("Erro ao criar chamado:", err);
      clientRequestIdRef.current = null;
      const msg = err?.message || "";
      const isNetworkError = msg.includes("Failed to fetch") || (err?.name === "TypeError" && !msg);

      // Bloqueio do backend: chamado anterior sem avaliação
      if (msg.includes("AVALIACAO_PENDENTE")) {
        const pendingId = err?.hint || lastClosedTicketId;
        setHasPendingEvaluation(true);
        if (pendingId) setLastClosedTicketId(pendingId);
        toast.error("Avaliação obrigatória pendente", {
          description: "Avalie o chamado anterior antes de abrir um novo.",
          action: pendingId
            ? { label: "Avaliar agora", onClick: () => navigate(`/chamados/${pendingId}?avaliar=1`) }
            : undefined,
        });
        return;
      }

      if (isNetworkError) {
        toast.error("Erro de conexão ou permissão", {
          description: "O servidor não respondeu. Verifique sua internet ou tente sair e entrar novamente no sistema."
        });
      } else {
        toast.error("Não foi possível abrir o chamado", {
          description: `Erro: ${msg || "O sistema encontrou uma falha ao processar sua solicitação. Tente novamente."}`
        });
      }
    },
  });


  const onInvalid = () => {
    const firstMsg = Object.values(errors)[0]?.message as string | undefined;
    toast.error(firstMsg || "Verifique os campos destacados em vermelho.");
  };

  const handleAIApproval = (data: {
    title: string;
    description: string;
    clientRequestId: string;
    source: "ai_summary" | "ai_fallback";
    categoryId?: string;
    subcategoryId?: string;
    categoryName?: string;
    subcategoryName?: string;
  }) => {
    if (hasPendingEvaluation) {
      toast.error("Erro ao abrir chamado: Você possui um chamado pendente de avaliação. Por favor, avalie o chamado anterior antes de abrir um novo.");
      return;
    }

    // Reaproveita o client_request_id da sessão da IA para garantir idempotência no submit.
    clientRequestIdRef.current = data.clientRequestId;

    form.setValue("title", data.title);
    // Removemos prefixos repetitivos ou mensagens de erro da IA antes de preencher o formulário
    const cleanDescription = data.description
      .replace(/^RELATO DO PROBLEMA:\n/i, "")
      .replace(/^Falha na IA\.$/i, "");

    form.setValue("problem_description", cleanDescription);

    // Pré-seleciona categoria sugerida pela IA. A subcategoria é aplicada após o
    // carregamento da lista (useEffect abaixo), e o campo pisca em laranja para o
    // usuário confirmar.
    if (data.categoryId) {
      form.setValue("category_id", data.categoryId, { shouldValidate: true });
      if (data.subcategoryId) {
        setPendingSubcategoryId(data.subcategoryId);
      }
    }

    setShowForm(true);
    toast.info(
      data.source === "ai_fallback"
        ? "A IA oscilou, mas o formulário foi liberado. Confira os campos antes de enviar."
        : data.subcategoryId
        ? "Formulário liberado. Confirme a subcategoria destacada em laranja."
        : "Formulário liberado. Por favor, preencha os detalhes."
    );
  };

  // Aplica a subcategoria sugerida pela IA assim que a lista carrega, abre o select
  // e dispara o pisca-pisca laranja por alguns segundos para chamar a atenção do usuário.
  useEffect(() => {
    if (!pendingSubcategoryId) return;
    if (!subcategories || subcategories.length === 0) return;
    const exists = subcategories.some((s: any) => s.id === pendingSubcategoryId);
    if (!exists) {
      setPendingSubcategoryId(null);
      return;
    }
    form.setValue("subcategory_id", pendingSubcategoryId, { shouldValidate: true });
    setPulseSubcategory(true);
    // Abre o select e rola até o campo para o usuário confirmar
    setTimeout(() => {
      const el = document.getElementById("field-subcategory-trigger");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      setSubcategoryOpen(true);
    }, 300);
    setPendingSubcategoryId(null);
    // Mantém o destaque laranja por 6s
    const t = setTimeout(() => setPulseSubcategory(false), 6000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subcategories, pendingSubcategoryId]);

  // Dispara alerta de divergência: pisca categoria + subcategoria em laranja
  // e abre um pop-up informando que o assunto não condiz com a escolha.
  const triggerMismatchAlert = (chosenCategoryId: string, chosenSubcategoryId?: string) => {
    const s = aiCategory.suggestion;
    if (!s || !s.category_id) return;
    // Só alerta se a IA tem alta confiança e a escolha diverge da sugestão
    if (aiCategory.status !== "success") return;
    const divergesCat = chosenCategoryId && chosenCategoryId !== s.category_id;
    const divergesSub =
      chosenSubcategoryId && s.subcategory_id && chosenSubcategoryId !== s.subcategory_id;
    if (!divergesCat && !divergesSub) return;

    const allCats = allCategoriesAndSubs?.categories ?? [];
    const allSubs = allCategoriesAndSubs?.subcategories ?? [];
    const suggestedCategoryName =
      s.category_name || allCats.find((c: any) => c.id === s.category_id)?.name;
    const suggestedSubcategoryName =
      s.subcategory_name || allSubs.find((x: any) => x.id === s.subcategory_id)?.name;
    const chosenCategoryName = allCats.find((c: any) => c.id === chosenCategoryId)?.name;
    const chosenSubcategoryName = chosenSubcategoryId
      ? allSubs.find((x: any) => x.id === chosenSubcategoryId)?.name
      : undefined;

    setPulseCategory(true);
    setPulseSubcategory(true);
    if (mismatchTimerRef.current) clearTimeout(mismatchTimerRef.current);
    mismatchTimerRef.current = setTimeout(() => {
      setPulseCategory(false);
      setPulseSubcategory(false);
    }, 6000);

    toast.warning("O assunto não condiz com a categoria selecionada.", {
      description: `IA sugere: ${suggestedCategoryName ?? "?"}${
        suggestedSubcategoryName ? ` › ${suggestedSubcategoryName}` : ""
      }`,
    });
    setMismatchDialog({
      open: true,
      suggestedCategoryName,
      suggestedSubcategoryName,
      chosenCategoryName,
      chosenSubcategoryName,
      categoryWrong: !!divergesCat,
      subcategoryWrong: !!divergesSub,
    });

    logAiCategoryEvent({
      event: "mismatch_shown",
      userId: user?.id,
      titlePreview: watchedTitle,
      suggestedCategoryId: s.category_id,
      suggestedCategoryName,
      suggestedSubcategoryId: s.subcategory_id,
      suggestedSubcategoryName,
      chosenCategoryId,
      chosenSubcategoryId,
      confidence: s.confidence,
      elapsedMs: aiCategory.elapsedMs,
    });
  };

  const applyAiSuggestionFromMismatch = (auto = false) => {
    const s = aiCategory.suggestion;
    if (!s?.category_id) {
      setMismatchDialog({ open: false });
      return;
    }
    form.setValue("category_id", s.category_id, { shouldValidate: true });
    setAiAppliedCategoryId(s.category_id);
    setAiManualCategory(false);
    if (s.subcategory_id) {
      setTimeout(() => {
        form.setValue("subcategory_id", s.subcategory_id!, { shouldValidate: true });
        setAiAppliedSubcategoryId(s.subcategory_id!);
        setAiManualSubcategory(false);
      }, 60);
    }
    setPulseCategory(false);
    setPulseSubcategory(false);
    setMismatchDialog({ open: false });
    toast.success(
      auto
        ? `Assunto corrigido automaticamente para: ${s.category_name}${s.subcategory_name ? ` › ${s.subcategory_name}` : ""}`
        : `Sugestão da IA aplicada: ${s.category_name}${s.subcategory_name ? ` › ${s.subcategory_name}` : ""}`,
    );
    logAiCategoryEvent({
      event: auto ? "auto_fixed" : "applied",
      userId: user?.id,
      titlePreview: watchedTitle,
      suggestedCategoryId: s.category_id,
      suggestedCategoryName: s.category_name,
      suggestedSubcategoryId: s.subcategory_id,
      suggestedSubcategoryName: s.subcategory_name,
      confidence: s.confidence,
      elapsedMs: aiCategory.elapsedMs,
    });
  };

  const denyAiSuggestionFromMismatch = () => {
    const s = aiCategory.suggestion;
    setMismatchDialog({ open: false });
    logAiCategoryEvent({
      event: "denied",
      userId: user?.id,
      titlePreview: watchedTitle,
      suggestedCategoryId: s?.category_id,
      suggestedCategoryName: s?.category_name,
      suggestedSubcategoryId: s?.subcategory_id,
      suggestedSubcategoryName: s?.subcategory_name,
      chosenCategoryId: form.getValues("category_id"),
      chosenSubcategoryId: form.getValues("subcategory_id"),
      confidence: s?.confidence,
      elapsedMs: aiCategory.elapsedMs,
    });
  };

  // Auto-fix bloqueante: antes do submit, se a escolha do usuário diverge da
  // sugestão da IA, aplica a sugestão automaticamente e impede o envio para
  // que o usuário visualize a correção.
  const ensureNoMismatchOrAutoFix = (): boolean => {
    const s = aiCategory.suggestion;
    if (aiCategory.status !== "success" || !s?.category_id) return true;
    const curCat = form.getValues("category_id");
    const curSub = form.getValues("subcategory_id");
    const divergesCat = curCat && curCat !== s.category_id;
    const divergesSub =
      curSub && s.subcategory_id && curSub !== s.subcategory_id;
    if (!divergesCat && !divergesSub) return true;
    applyAiSuggestionFromMismatch(true);
    return false;
  };


  const titleSuggestionsId = useMemo(() => "recent-ticket-titles", []);


  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12 relative">
      <NewTicketWarningDialog userId={user?.id} />
      {hasPendingEvaluation && (
        <Alert variant="destructive" className="mb-6 animate-in fade-in slide-in-from-top-4 duration-500">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Avaliação Pendente</AlertTitle>
          <AlertDescription>
            Você possui um chamado pendente de avaliação. Por favor, avalie o chamado anterior antes de abrir um novo.
          </AlertDescription>
        </Alert>
      )}

      <Dialog
        open={mismatchDialog.open}
        onOpenChange={(o) => {
          if (!o) denyAiSuggestionFromMismatch();
          else setMismatchDialog((m) => ({ ...m, open: o }));
        }}
      >
        <DialogContent
          className="border-orange-500"
          aria-labelledby="mismatch-title"
          aria-describedby="mismatch-desc"
          onOpenAutoFocus={(e) => {
            // Foca o botão de aplicar sugestão (ação primária)
            e.preventDefault();
            requestAnimationFrame(() => {
              document.getElementById("mismatch-apply-btn")?.focus();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle
              id="mismatch-title"
              className="flex items-center gap-2 text-orange-600"
            >
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
              {mismatchDialog.categoryWrong && mismatchDialog.subcategoryWrong
                ? "Categoria e Subcategoria não condizem com o assunto"
                : mismatchDialog.categoryWrong
                ? "Categoria não condiz com o assunto"
                : "Subcategoria não condiz com o assunto"}
            </DialogTitle>
            <DialogDescription id="mismatch-desc">
              Com base no título/assunto informado, a IA detectou divergência
              {mismatchDialog.categoryWrong && mismatchDialog.subcategoryWrong
                ? " em ambos os campos abaixo."
                : mismatchDialog.categoryWrong
                ? " na Categoria selecionada."
                : " na Subcategoria selecionada."}{" "}
              Pressione Esc para fechar ou Tab para navegar.
            </DialogDescription>
          </DialogHeader>

          {/* Lista do que está errado */}
          <div
            className="rounded-md border-2 border-red-400 bg-red-50 p-3 text-sm dark:bg-red-950/30"
            role="alert"
            aria-live="assertive"
          >
            <div className="text-[10px] uppercase font-bold text-red-700 dark:text-red-300 mb-1">
              Campo(s) com erro
            </div>
            <ul className="list-disc pl-5 text-red-700 dark:text-red-300 font-medium space-y-0.5">
              {mismatchDialog.categoryWrong && (
                <li>
                  Categoria:{" "}
                  <span className="line-through opacity-80">
                    {mismatchDialog.chosenCategoryName ?? "—"}
                  </span>
                </li>
              )}
              {mismatchDialog.subcategoryWrong && (
                <li>
                  Subcategoria:{" "}
                  <span className="line-through opacity-80">
                    {mismatchDialog.chosenSubcategoryName ?? "—"}
                  </span>
                </li>
              )}
            </ul>
          </div>

          <div
            className="space-y-3 text-sm"
            role="group"
            aria-label="Comparação entre sua escolha e a sugestão da IA"
          >
            <div className="rounded-md border bg-muted/40 p-3">
              <div className="text-[10px] uppercase opacity-60 mb-1">Sua escolha</div>
              <div className="font-medium">
                <span className={cn(mismatchDialog.categoryWrong && "text-red-600 font-semibold")}>
                  {mismatchDialog.chosenCategoryName ?? "—"}
                </span>
                {mismatchDialog.chosenSubcategoryName && (
                  <>
                    {" › "}
                    <span className={cn(mismatchDialog.subcategoryWrong && "text-red-600 font-semibold")}>
                      {mismatchDialog.chosenSubcategoryName}
                    </span>
                  </>
                )}
              </div>
            </div>
            <div className="rounded-md border border-emerald-400 bg-emerald-50 p-3 dark:bg-emerald-950/30">
              <div className="text-[10px] uppercase opacity-70 mb-1 text-emerald-700 dark:text-emerald-400">
                Sugestão correta da IA
              </div>
              <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                {mismatchDialog.suggestedCategoryName ?? "—"}
                {mismatchDialog.suggestedSubcategoryName
                  ? ` › ${mismatchDialog.suggestedSubcategoryName}`
                  : ""}
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={denyAiSuggestionFromMismatch}
              aria-label="Manter minha escolha de categoria"
            >
              Manter minha escolha
            </Button>
            <Button
              id="mismatch-apply-btn"
              className="bg-orange-600 hover:bg-orange-700 text-white"
              onClick={() => applyAiSuggestionFromMismatch(false)}
              aria-label="Aplicar sugestão da IA"
            >
              <Sparkles className="h-4 w-4 mr-1" aria-hidden="true" />
              Aplicar sugestão da IA
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>




      <Dialog open={showDraftDialog} onOpenChange={setShowDraftDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Encontramos um rascunho</DialogTitle>
            <DialogDescription>Deseja continuar de onde parou?</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive hover:bg-destructive/10"
              onClick={handleDiscardDraft}
            >
              Descartar e iniciar novo
            </Button>
            <Button onClick={handleRestoreDraft} className="btn-3d-ai">
              Continuar preenchimento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmOpen}
        onOpenChange={(o) => {
          if (!createTicketMutation.isPending) setConfirmOpen(o);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar envio do chamado?</DialogTitle>
            <DialogDescription>
              {hasPendingEvaluation 
                ? "O chamado será salvo como rascunho, mas você não poderá enviá-lo até realizar a avaliação pendente."
                : "Revise os dados antes de finalizar. Após enviar, o chamado entrará na fila de atendimento."}
            </DialogDescription>
          </DialogHeader>
          {pendingValues && (
            <div className="space-y-2 text-sm bg-muted/40 rounded-md p-3 max-h-64 overflow-auto">
              <p><b>Título:</b> {pendingValues.title}</p>
              <p><b>Solicitante:</b> {pendingValues.full_name} — {pendingValues.job_title}</p>
              <p><b>Telefone:</b> {pendingValues.ddd || "27"} {pendingValues.phone}</p>
              <p><b>Patrimônio:</b> {pendingValues.patrimony}</p>
              <p><b>Unidade:</b> {pendingValues.location_unit === "vale" ? "Vale" : "Sede"}</p>
              {pendingValues.location && (
                <p><b>Localização:</b> {pendingValues.location}{pendingValues.location === "CONTRATO VALE" && pendingValues.contract_name ? ` — ${pendingValues.contract_name}` : ""}</p>
              )}
              <p><b>Urgência:</b> {pendingValues.urgency} | <b>Impacto:</b> {pendingValues.impact}</p>
              <p className="whitespace-pre-wrap"><b>Descrição:</b> {pendingValues.problem_description}</p>
              {attachments.length > 0 && (
                <p><b>Anexos:</b> {attachments.length} arquivo(s)</p>
              )}
            </div>
          )}
          <DialogFooter className="flex gap-2">
            <Button
              variant="outline"
              disabled={createTicketMutation.isPending}
              onClick={() => setConfirmOpen(false)}
            >
              Revisar
            </Button>
            <Button
              disabled={createTicketMutation.isPending || hasPendingEvaluation}
              onClick={() => {
                if (hasPendingEvaluation) {
                  toast.error("Envio bloqueado. Realize a avaliação pendente primeiro.");
                  return;
                }
                if (pendingValues) {
                  createTicketMutation.mutate(pendingValues, {
                    onSettled: () => setConfirmOpen(false),
                  });
                }
              }}
            >
              {createTicketMutation.isPending ? (
                <RefreshCw className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              {hasPendingEvaluation ? "Envio Bloqueado" : "Confirmar e enviar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {hasPendingEvaluation && (
        <Alert variant="destructive" className="bg-destructive/10 border-destructive/20 mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle className="font-bold uppercase text-xs">Avaliação Obrigatória Pendente</AlertTitle>
          <AlertDescription className="text-xs font-medium">
            Você não pode abrir novos chamados até avaliar o atendimento do seu último chamado finalizado.
            <Button 
              variant="link" 
              className="p-0 h-auto text-xs ml-2 font-bold underline"
              onClick={() => navigate(`/chamados/${lastClosedTicketId}`)}
            >
              Clique aqui para avaliar agora.
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full hover:bg-primary/10"
            onClick={() => navigate("/chamados")}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight facom-text-shimmer">
              Novo Chamado
            </h1>
            <p className="text-muted-foreground font-medium uppercase text-xs tracking-widest mt-1 opacity-70">
              Central de Serviços FACOM
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <AnimatePresence>
            {isSaving && (
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="flex items-center gap-2 text-xs text-blue-600 font-medium bg-blue-50 px-3 py-1 rounded-full border border-blue-100"
              >
                <Loader2 className="h-3 w-3 animate-spin" />
                Salvando rascunho...
              </motion.div>
            )}
            {!isSaving && lastSaved && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-xs text-muted-foreground flex items-center gap-1 bg-muted/30 px-3 py-1 rounded-full"
              >
                <Save className="h-3 w-3" />
                Salvo às {lastSaved.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </motion.div>
            )}
          </AnimatePresence>

          {(draft || (dbDrafts && dbDrafts.length > 0)) && (
            <div className="flex items-center gap-2 border-l pl-2 ml-2">
              <Dialog open={showDraftsList} onOpenChange={setShowDraftsList}>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowDraftsList(true)}
                  className="h-8 gap-2 text-blue-600 border-blue-200 hover:bg-blue-50"
                >
                  <History className="h-4 w-4" />
                  Rascunhos ({dbDrafts?.length || 0})
                </Button>
                <DialogContent className="max-w-2xl">
                  <DialogHeader>
                    <div className="flex items-center justify-between">
                      <DialogTitle>Seus Rascunhos Salvos</DialogTitle>
                      <Button variant="outline" size="sm" onClick={handleExportDrafts} className="gap-2">
                        <Download className="h-4 w-4" /> Exportar JSON
                      </Button>
                    </div>
                    <DialogDescription>
                      Recupere ou gerencie seus rascunhos salvos no servidor.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2">
                    {dbDrafts && dbDrafts.length > 0 ? (
                      dbDrafts.map((d: any) => (
                        <div key={d.id} className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border border-border group hover:border-blue-300 transition-colors">
                          <div className="flex-1 min-w-0 mr-4">
                            {isRenaming === d.id ? (
                              <div className="flex items-center gap-2">
                                <Input 
                                  value={newName} 
                                  onChange={(e) => setNewName(e.target.value)}
                                  className="h-8 py-1"
                                  autoFocus
                                  onKeyDown={(e) => e.key === 'Enter' && handleRenameDraft(d.id)}
                                />
                                <Button size="sm" onClick={() => handleRenameDraft(d.id)}>OK</Button>
                                <Button size="sm" variant="ghost" onClick={() => setIsRenaming(null)}>X</Button>
                              </div>
                            ) : (
                              <>
                                <h4 className="font-bold text-sm truncate">{d.name}</h4>
                                <p className="text-xs text-muted-foreground">
                                  Modificado em {new Date(d.last_modified).toLocaleString()}
                                </p>
                              </>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button 
                              size="sm" 
                              variant="ghost" 
                              className="h-8 w-8 p-0 hover:bg-blue-50 text-blue-500"
                              onClick={() => { setIsRenaming(d.id); setNewName(d.name); }}
                              title="Renomear rascunho"
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button 
                              size="sm" 
                              variant="outline"
                              className="h-8 border-blue-200 text-blue-600 hover:bg-blue-50"
                              onClick={() => handleRestoreDraft(d)}
                            >
                              Carregar
                            </Button>
                            <Button 
                              size="sm" 
                              variant="ghost" 
                              className="text-destructive h-8 w-8 p-0 hover:bg-destructive/10"
                              onClick={() => handleDeleteDraft(d.id)}
                              title="Excluir rascunho"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        Nenhum rascunho salvo no servidor.
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-4 border-t border-border">
                    <h5 className="text-xs font-bold uppercase mb-2 opacity-50">Log de Sincronização</h5>
                    <div className="space-y-1">
                      {draftLogs?.map((log: any) => (
                        <div key={log.id} className="flex justify-between text-[10px] items-center">
                          <span className={cn(
                            log.status === 'success' ? "text-green-600" : "text-red-600",
                            "font-medium"
                          )}>
                            ● {log.message}
                          </span>
                          <span className="text-muted-foreground">
                            {new Date(log.created_at).toLocaleTimeString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </DialogContent>
              </Dialog>

              {showForm && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleManualSave}
                    disabled={isSaving}
                    className="h-8 gap-2 text-blue-600 border-blue-200 hover:bg-blue-50"
                  >
                    <Save className="h-4 w-4" />
                    {isSaving ? "Salvando..." : "Salvar Agora"}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleDiscardDraft}
                    className="h-8 gap-2 text-destructive border-destructive/20 hover:bg-destructive/5"
                  >
                    <Trash2 className="h-4 w-4" />
                    Limpar Atual
                  </Button>
                </div>
              )}
            </div>
          )}

          {showForm && (
            <Button
              variant="outline"
              className="rounded-xl border-primary/20 bg-primary/5 hover:bg-primary/10 font-bold w-fit px-4 whitespace-nowrap"
              onClick={() => {
                setShowForm(false);
                setShowAIPrompt(false);
              }}
            >
              <Bot className="w-4 h-4 mr-2 shrink-0" />
              <span>Assistente Virtual</span>
            </Button>
          )}
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {showAIPrompt ? (
          <motion.div
            key="ai-prompt"
            className="flex flex-col items-center justify-center space-y-8 py-12"
          >
            <div className="bg-primary/10 p-6 rounded-full">
              <Bot className="h-16 w-16 text-primary animate-bounce" />
            </div>
            <div className="text-center space-y-4 max-w-lg">
              <h2 className="text-2xl font-black uppercase tracking-tight">
                Converse com a IA antes de abrir o chamado
              </h2>
              <p className="text-muted-foreground font-medium italic">
                Nosso assistente pode resolver seu problema instantaneamente.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-4 w-full max-w-lg items-center">
              <Button
                variant="default"
                size="lg"
                className="flex-1 h-auto py-6 font-black uppercase tracking-widest bg-primary shadow-lg text-xl border-none"
                onClick={() => setShowAIPrompt(false)}
              >
                <Bot className="mr-3 h-8 w-8" />
                <span>ASSISTENTE VIRTUAL</span>
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="flex-1 h-auto py-6 font-bold uppercase tracking-widest border-primary/20"
                onClick={() => {
                  if (hasPendingEvaluation) {
                    toast.error(`Avaliação pendente: Antes de abrir um novo chamado, avalie o atendimento concluído do chamado #${(window as any)._pendingTicketNumber || ''}.`, {
                      action: {
                        label: "Avaliar chamado agora",
                        onClick: () => navigate(`/chamados/${lastClosedTicketId}`)
                      },
                      duration: 8000
                    });
                    return;
                  }
                  setShowAIPrompt(false);
                  setShowForm(true);
                }}
              >
                Abrir chamado direto
              </Button>
            </div>
          </motion.div>
        ) : !showForm ? (
          <motion.div key="ai-step" className="space-y-6">
            <Alert className="bg-primary/5 border-primary/20 glass-card">
              <Sparkles className="h-5 w-5 text-primary" />
              <AlertTitle className="text-primary font-bold">
                Fluxo Inteligente de Atendimento
              </AlertTitle>
              <AlertDescription className="text-sm font-medium opacity-80">
                Para garantir a melhor solução, converse primeiro com nosso Assistente Técnico.
              </AlertDescription>
            </Alert>
            <TicketAIConsultant onApproval={handleAIApproval} />
          </motion.div>
        ) : (
          <motion.div key="form-step">
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(
                  (v) => {
                    if (!ensureNoMismatchOrAutoFix()) return;
                    setPendingValues(v);
                    setConfirmOpen(true);
                  },
                  onInvalid,
                )}
                className="space-y-8"
              >
                {/* SOLICITANTE */}
                <Card className="glass-card overflow-hidden border-none shadow-xl">
                  <div className="h-2 bg-gradient-to-r from-facom-orange via-facom-yellow to-facom-blue" />
                  <CardHeader>
                    <CardTitle className="flex items-center gap-3 text-xl font-bold">
                      <Users className="h-6 w-6 text-primary" /> Solicitante
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <FormField
                        control={form.control}
                        name="full_name"
                        render={({ field, fieldState }) => (
                          <FormItem className="relative">
                            <FormLabel className="text-xs font-bold uppercase opacity-70">
                              Nome Completo <span className="text-destructive">*</span>
                            </FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                placeholder="Ex: Maria Silva"
                                className={cn(fieldState.invalid && errorRing)}
                              />
                            </FormControl>
                            <FormDescription className="text-[10px] uppercase opacity-60">
                              Informe nome e sobrenome.
                            </FormDescription>
                            <FormMessage />
                            <ErrorArrow show={fieldState.invalid} />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="job_title"
                        render={({ field, fieldState }) => (
                          <FormItem className="relative">
                            <FormLabel className="text-xs font-bold uppercase opacity-70">
                              Cargo Exercido <span className="text-destructive">*</span>
                            </FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                placeholder="Ex: Analista Administrativo"
                                className={cn(fieldState.invalid && errorRing)}
                              />
                            </FormControl>
                            <FormMessage />
                            <ErrorArrow show={fieldState.invalid} />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <FormField
                        control={form.control}
                        name="phone"
                        render={({ field, fieldState }) => (
                          <FormItem className="relative">
                            <FormLabel className="text-xs font-bold uppercase opacity-70">
                              Telefone <span className="text-destructive">*</span>
                            </FormLabel>
                            <FormControl>
                              <div
                                className={cn(
                                  "flex items-center rounded-md border border-input bg-transparent shadow-sm focus-within:ring-1 focus-within:ring-ring overflow-hidden",
                                  fieldState.invalid &&
                                    "border-2 border-destructive ring-4 ring-destructive/40 animate-pulse",
                                )}
                              >
                                <DDDSelect
                                  value={form.watch("ddd") || ""}
                                  onChange={(d) =>
                                    form.setValue("ddd", d, { shouldValidate: true, shouldDirty: true })
                                  }
                                  invalid={!!form.formState.errors.ddd}
                                  className="h-9 w-[58px] rounded-none border-0 border-r border-input bg-muted/60 font-semibold text-center px-1"
                                />
                                <input
                                  id="field-phone"
                                  inputMode="numeric"
                                  placeholder="xxxxx-xxxx"
                                  maxLength={10}
                                  value={field.value}
                                  onChange={(e) => {
                                    const v = formatLocalPhone(e.target.value);
                                    field.onChange(v);
                                    if (/^\d{5}-\d{4}$/.test(v)) {
                                      focusNext("field-patrimony");
                                    }
                                  }}
                                  onBlur={field.onBlur}
                                  className="flex-1 bg-transparent px-3 py-2 text-base md:text-sm outline-none"
                                />
                              </div>
                            </FormControl>
                            <FormDescription className="text-[10px] uppercase opacity-60">
                              Selecione o DDD na lista. Padrão (27) já vem preenchido.
                            </FormDescription>


                            <FormMessage />
                            <ErrorArrow show={fieldState.invalid} />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="patrimony"
                        render={({ field, fieldState }) => (
                          <FormItem className="relative">
                            <FormLabel className="text-xs font-bold uppercase opacity-70">
                              Patrimônio FACOM <span className="text-destructive">*</span>
                            </FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                id="field-patrimony"
                                inputMode="numeric"
                                placeholder="Ex: 001234"
                                maxLength={6}
                                onChange={(e) => {
                                  const v = formatPatrimony(e.target.value);
                                  field.onChange(v);
                                  if (/^\d{6}$/.test(v)) {
                                    focusNext("loc-vale");
                                  }
                                }}
                                className={cn(
                                  "tracking-widest font-mono",
                                  fieldState.invalid && errorRing,
                                )}
                              />
                            </FormControl>
                            <FormDescription className="text-[10px] uppercase opacity-60">
                              São necessários 6 algarismos do número, incluindo os zeros.
                            </FormDescription>
                            <FormMessage />
                            <ErrorArrow show={fieldState.invalid} />
                          </FormItem>
                        )}
                      />
                    </div>

                    <FormField
                      control={form.control}
                      name="location_unit"
                      render={({ field, fieldState }) => (
                        <FormItem
                          className={cn(
                            "relative rounded-md p-3 border",
                            fieldState.invalid
                              ? "border-2 border-destructive ring-4 ring-destructive/40 animate-pulse"
                              : "border-input",
                          )}
                        >
                          <FormLabel className="text-xs font-bold uppercase opacity-70">
                            Onde você está alocado?{" "}
                            <span className="text-destructive">*</span>
                          </FormLabel>
                          <FormControl>
                            <RadioGroup
                              value={field.value}
                              onValueChange={(v) => {
                                field.onChange(v);
                                if (v === "vale" || v === "sede") {
                                  focusNext("btn-save-requester", 80);
                                }
                              }}
                              className="flex gap-6 mt-2"
                            >
                              <label className="flex items-center gap-2 cursor-pointer">
                                <RadioGroupItem value="vale" id="loc-vale" />
                                <span className="font-medium">Vale</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <RadioGroupItem value="sede" id="loc-sede" />
                                <span className="font-medium">Sede</span>
                              </label>
                            </RadioGroup>
                          </FormControl>
                          <FormMessage />
                          <ErrorArrow show={fieldState.invalid} />
                        </FormItem>
                      )}
                    />

                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t">
                      <p className="text-xs text-muted-foreground">
                        Salve esses dados no seu perfil para que sejam pré-preenchidos automaticamente nos próximos chamados.
                      </p>
                      <Button
                        id="btn-save-requester"
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleSaveRequesterProfile}
                        disabled={savingProfile}
                      >
                        {savingProfile ? (
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4 mr-2" />
                        )}
                        Salvar dados do solicitante
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* DETALHES */}
                <Card className="glass-card border-none shadow-xl">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <CardTitle className="text-xl font-bold flex items-center gap-3">
                        <AlertCircle className="h-6 w-6 text-primary" /> Detalhes da Ocorrência
                      </CardTitle>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          form.setValue(
                            "title",
                            "Solicitação de Treinamento Introdutório – Acesso e Uso dos Recursos de TI FACOM",
                            { shouldDirty: true, shouldValidate: true }
                          );
                          form.setValue("category_id", "b326fbc2-efde-456e-b314-b05a20fdb4cd", {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          form.setValue("subcategory_id", "8ff043cc-1f88-4807-88af-aeda0429585f", {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          form.setValue("problem_description", TRAINING_REQUEST_TEMPLATE, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          toast.success("Modelo aplicado", {
                            description: "Template de Treinamento Introdutório carregado.",
                          });
                        }}
                      >
                        Usar modelo: Treinamento Introdutório
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <FormField
                      control={form.control}
                      name="title"
                      render={({ field, fieldState }) => (
                        <FormItem className="relative">
                          <FormLabel className="text-xs font-bold uppercase opacity-70 flex items-center gap-2 flex-wrap">
                            <span>Título / Assunto <span className="text-destructive">*</span></span>
                            <DraftStatusBadge status={titleDraftStatus} />
                          </FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              id="field-title"
                              placeholder="Ex: Sem acesso ao sistema"
                              list={recentTitles.length ? titleSuggestionsId : undefined}
                              className={cn(fieldState.invalid && errorRing)}
                            />
                          </FormControl>
                          {recentTitles.length > 0 && (
                            <datalist id={titleSuggestionsId}>
                              {recentTitles.map((t) => (
                                <option key={t} value={t} />
                              ))}
                            </datalist>
                          )}
                          {recentTitles.length > 0 && (
                            <FormDescription className="text-[10px] uppercase opacity-60">
                              Sugestões dos seus {recentTitles.length} últimos títulos disponíveis.
                            </FormDescription>
                          )}
                          <FormMessage />
                          <ErrorArrow show={fieldState.invalid} />
                        </FormItem>
                      )}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <FormField
                        control={form.control}
                        name="category_id"
                        render={({ field, fieldState }) => (
                          <FormItem className="relative">
                            <FormLabel className={cn(
                              "text-xs font-bold uppercase opacity-70 flex items-center gap-2 flex-wrap",
                              pulseCategory && "text-orange-600 opacity-100"
                            )}>
                              <span>Categoria <span className="text-destructive">*</span></span>
                              <FieldFeedbackBadge state={categoryFeedback} />
                              {pulseCategory && (
                                <span className="text-[10px] font-black uppercase tracking-widest text-orange-600 animate-pulse">
                                  ⚠ Não condiz com o assunto
                                </span>
                              )}
                              {aiCategory.status === "loading" && (
                                <Badge variant="outline" className="text-[9px] gap-1 normal-case">
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  Analisando categoria...
                                </Badge>
                              )}
                              {aiCategory.status === "success" &&
                                aiAppliedCategoryId === field.value &&
                                !aiManualCategory && (
                                  <Badge className="text-[9px] gap-1 normal-case bg-primary/10 text-primary border-primary/30">
                                    <Sparkles className="h-3 w-3" />
                                    Sugerido por IA
                                  </Badge>
                                )}
                              {(aiCategory.status === "success" ||
                                aiCategory.status === "low_confidence") &&
                                aiCategory.elapsedMs != null && (
                                  <Badge
                                    variant="outline"
                                    className="text-[9px] gap-1 normal-case text-emerald-700 border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 dark:text-emerald-300"
                                    aria-live="polite"
                                    title="Tempo de resposta da IA"
                                  >
                                    ⚡ IA respondeu em {aiCategory.elapsedMs} ms
                                  </Badge>
                                )}
                              {aiManualCategory && field.value && (
                                <Badge variant="outline" className="text-[9px] normal-case">
                                  Selecionado manualmente
                                </Badge>
                              )}
                              {(aiCategory.status === "low_confidence" || aiCategory.status === "error") &&
                                !field.value && (
                                  <Badge variant="outline" className="text-[9px] normal-case text-muted-foreground">
                                    Seleção manual necessária
                                  </Badge>
                                )}
                            </FormLabel>
                            <Select
                              onValueChange={(v) => {
                                field.onChange(v);
                                if (v !== aiAppliedCategoryId) setAiManualCategory(true);
                                triggerMismatchAlert(v, form.getValues("subcategory_id"));
                                // Avança para subcategoria assim que carregar
                                focusNext("field-subcategory-trigger", 250);
                              }}
                              value={field.value}
                            >
                              <FormControl>
                                <SelectTrigger
                                  id="field-category-trigger"
                                  className={cn(
                                    fieldState.invalid && errorRing,
                                    getFieldFeedbackClasses(categoryFeedback, prefersReducedMotion),
                                  )}
                                >
                                  <SelectValue placeholder="Selecione" />
                                </SelectTrigger>


                              </FormControl>

                              <SelectContent>
                                {categories?.map((c) => (
                                  <SelectItem key={c.id} value={c.id}>
                                    {c.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {aiCategory.status === "success" &&
                              aiAppliedCategoryId === field.value &&
                              aiCategory.suggestion?.reason && (
                                <FormDescription className="text-[10px] opacity-60">
                                  {aiCategory.suggestion.reason}
                                </FormDescription>
                              )}
                            <FormMessage />
                            <ErrorArrow show={fieldState.invalid} />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="subcategory_id"
                        render={({ field, fieldState }) => (
                          <FormItem className="relative">
                            <FormLabel
                              className={cn(
                                "text-xs font-bold uppercase opacity-70",
                                pulseSubcategory && "text-orange-600 opacity-100"
                              )}
                            >
                              Subcategoria <span className="text-destructive">*</span>
                              <FieldFeedbackBadge state={subcategoryFeedback} className="ml-2" />
                              {pulseSubcategory && (
                                <span className="ml-2 text-[10px] font-black uppercase tracking-widest text-orange-600 animate-pulse">
                                  ← Confirme a sugestão da IA
                                </span>
                              )}
                              {aiCategory.status === "success" &&
                                aiAppliedSubcategoryId === field.value &&
                                field.value &&
                                !aiManualSubcategory && (
                                  <Badge className="ml-2 text-[9px] gap-1 normal-case bg-primary/10 text-primary border-primary/30">
                                    <Sparkles className="h-3 w-3" />
                                    Sugerido por IA
                                  </Badge>
                                )}
                            </FormLabel>
                            <Select
                              onValueChange={(v) => {
                                field.onChange(v);
                                if (v !== aiAppliedSubcategoryId) setAiManualSubcategory(true);
                                triggerMismatchAlert(form.getValues("category_id"), v);
                                setPulseSubcategory(false);
                                focusNext("field-problem-description", 200);
                              }}
                              value={field.value}
                              disabled={!selectedCategory}
                              open={subcategoryOpen}
                              onOpenChange={(o) => {
                                setSubcategoryOpen(o);
                                if (!o) setPulseSubcategory(false);
                              }}
                            >
                              <FormControl>
                                <SelectTrigger
                                  id="field-subcategory-trigger"
                                  className={cn(
                                    fieldState.invalid && errorRing,
                                    getFieldFeedbackClasses(subcategoryFeedback, prefersReducedMotion),
                                  )}
                                >
                                  <SelectValue placeholder="Selecione" />
                                </SelectTrigger>


                              </FormControl>
                              <SelectContent>
                                {subcategories?.map((s) => (
                                  <SelectItem key={s.id} value={s.id}>
                                    {s.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                            <ErrorArrow show={fieldState.invalid} />
                          </FormItem>
                        )}
                      />
                    </div>

                    <FormField
                      control={form.control}
                      name="problem_description"
                      render={({ field, fieldState }) => {
                        const wordCount = (field.value || "").trim().split(/\s+/).filter((w) => w.length > 0).length;
                        const pct = Math.min(100, (wordCount / 10) * 100);
                        const ok = wordCount >= 10;
                        return (
                        <FormItem className="relative">
                          <FormLabel className="text-xs font-bold uppercase text-primary flex items-center gap-2 flex-wrap">
                            <span>Relate o problema ou sugestão</span>
                            <DraftStatusBadge status={problemDraftStatus} />
                          </FormLabel>
                          <FormDescription className="text-[10px] uppercase font-bold opacity-70">
                            Informe pelo menos 10 palavras descrevendo o problema.
                          </FormDescription>
                          <div className="flex items-center gap-2 mb-1">
                            <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                              <div
                                className={cn(
                                  "h-full transition-all duration-300",
                                  ok ? "bg-emerald-500" : "bg-primary/60",
                                )}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className={cn("text-[11px] font-mono tabular-nums font-bold", ok ? "text-emerald-600" : "text-muted-foreground")}>
                              {Math.min(wordCount, 10)}/10 palavras
                            </span>
                          </div>
                          <FormControl>
                            <Textarea
                              {...field}
                              id="field-problem-description"
                              placeholder="Descreva aqui o que está acontecendo..."
                              className={cn(
                                "min-h-[100px] bg-background/50 border-primary/10 focus:border-primary/30 transition-all rounded-xl resize-none",
                                fieldState.invalid && errorRing,
                              )}
                            />
                          </FormControl>
                          <FormMessage />
                          <ErrorArrow show={fieldState.invalid} />
                        </FormItem>
                        );
                      }}
                    />


                  </CardContent>
                </Card>

                {/* ANEXOS */}
                <Card
                  className="glass-card border-none shadow-xl"
                  tabIndex={0}
                  onPaste={(e) => {
                    const items = Array.from(e.clipboardData?.items || []);
                    const imageFiles: File[] = [];
                    for (const it of items) {
                      if (it.kind === "file" && it.type.startsWith("image/")) {
                        const f = it.getAsFile();
                        if (f) {
                          // Renomeia print sem nome para evitar colisão
                          const ext = (f.type.split("/")[1] || "png").toLowerCase();
                          imageFiles.push(new File([f], f.name || `print-${Date.now()}.${ext}`, { type: f.type }));
                        }
                      }
                    }
                    if (imageFiles.length === 0) return;
                    e.preventDefault();
                    const tooBig = imageFiles.filter((f) => f.size > 5 * 1024 * 1024);
                    if (tooBig.length) toast.error("Print acima de 5 MB ignorado.");
                    const ok = imageFiles.filter((f) => f.size <= 5 * 1024 * 1024);
                    if (ok.length) {
                      setAttachments((prev) => [...prev, ...ok]);
                      toast.success(`${ok.length} print(s) colado(s) com sucesso. Veja a miniatura abaixo.`);
                    }
                  }}
                >
                  <CardHeader>
                    <CardTitle className="text-xl font-bold flex items-center gap-3">
                      <Paperclip className="h-6 w-6 text-primary" /> Anexos (opcional)
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">

                    <label
                      htmlFor="attachments-input"
                      className="flex items-center justify-center gap-2 cursor-pointer rounded-lg border-2 border-dashed border-primary/30 bg-primary/5 hover:bg-primary/10 transition px-4 py-6 text-sm font-medium"
                    >
                      <Paperclip className="h-4 w-4" />
                      Clique para anexar arquivos ou cole um print com Ctrl+V (até 5 MB cada)

                    </label>
                    <input
                      id="attachments-input"
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        const files = Array.from(e.target.files || []);
                        const tooBig = files.filter((f) => f.size > 5 * 1024 * 1024);
                        if (tooBig.length) {
                          toast.error(
                            `Arquivo(s) acima de 5 MB ignorado(s): ${tooBig.map((f) => f.name).join(", ")}`,
                          );
                        }
                        const ok = files.filter((f) => f.size <= 5 * 1024 * 1024);
                        setAttachments((prev) => [...prev, ...ok]);
                        e.target.value = "";
                      }}
                    />
                    {attachments.length > 0 && (
                      <ul className="space-y-2">
                        {attachments.map((f, idx) => (
                          <li
                            key={`${f.name}-${idx}`}
                            className="flex items-center justify-between gap-3 rounded-md border bg-background/60 px-3 py-2 text-sm"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="h-4 w-4 shrink-0 text-primary" />
                              <span className="truncate">{f.name}</span>
                              <span className="text-[10px] uppercase opacity-60 shrink-0">
                                {(f.size / 1024).toFixed(0)} KB
                              </span>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() =>
                                setAttachments((prev) => prev.filter((_, i) => i !== idx))
                              }
                            >
                              <XIcon className="h-4 w-4" />
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>


                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <Card className="glass-card p-6">
                    <FormField
                      control={form.control}
                      name="urgency"
                      render={({ field, fieldState }) => {
                        const aiSuggested =
                          !!aiUrgency?.success &&
                          aiUrgency.urgency_key === field.value &&
                          (aiUrgency.confidence ?? 0) >= minConfidence &&
                          !urgencyUserOverridden;
                        const aiLowConfidence =
                          !!aiUrgency &&
                          (aiUrgency.success === false || (aiUrgency.confidence ?? 0) < minConfidence);
                        return (
                          <FormItem>
                            <UrgencySelector
                              urgencies={
                                sla.urgencies.length
                                  ? sla.urgencies
                                  : ([
                                      { id: "1", key: "baixa", name: "Baixa", description: null, color: "#22c55e", sla_hours: 32, legend: "Solicitação simples ou sem impacto imediato.", display_order: 1, is_active: true },
                                      { id: "2", key: "media", name: "Média", description: null, color: "#eab308", sla_hours: 16, legend: "Impacto parcial, com alternativa.", display_order: 2, is_active: true },
                                      { id: "3", key: "alta", name: "Alta", description: null, color: "#f97316", sla_hours: 8, legend: "Usuário ou setor impedido de trabalhar.", display_order: 3, is_active: true },
                                      { id: "4", key: "critica", name: "Crítica", description: null, color: "#ef4444", sla_hours: 2, legend: "Parada geral ou risco operacional.", display_order: 4, is_active: true },
                                    ] as any)
                              }
                              value={field.value ?? null}
                              onChange={(key, opts) => {
                                setUrgencyUserOverridden(true);
                                field.onChange(key);
                                logSlaEvent({
                                  user_id: user?.id ?? null,
                                  event: opts?.confirmedHighPriority
                                    ? "sla_high_priority_confirmed"
                                    : "sla_urgency_manual_selected",
                                  new_urgency: key,
                                  source: aiSuggested ? "user_override_ai" : "manual",
                                });
                              }}
                              aiSuggested={aiSuggested}
                              aiConfidence={aiUrgency?.confidence ?? null}
                              aiReason={aiUrgency?.reason ?? null}
                              aiLowConfidence={aiLowConfidence}
                              popupEnabled={popupEnabled}
                              required
                              showError={!!fieldState.error}
                            />
                            <FormMessage />
                            {aiUrgencyLoading && (
                              <p className="text-xs text-muted-foreground mt-1">Analisando urgência com IA…</p>
                            )}
                          </FormItem>
                        );
                      }}
                    />
                  </Card>
                  <Card className="glass-card p-6 space-y-4">
                    <FormField
                      control={form.control}
                      name="location"
                      render={({ field, fieldState }) => {
                        const isVale = form.watch("location_unit") === "vale";
                        return (
                          <FormItem className="relative">
                            <FormLabel className="text-xs font-bold uppercase opacity-70">
                              {isVale
                                ? "Localização (CANTEIRO CENTRAL ou CONTRATO VALE)"
                                : "Localização (sala / setor)"}
                              <span className="text-destructive ml-1">*</span>
                            </FormLabel>
                            <FormControl>
                              {isVale ? (
                                <Select
                                  value={field.value || ""}
                                  onValueChange={(v) => {
                                    field.onChange(v);
                                    if (v !== "CONTRATO VALE") {
                                      form.setValue("contract_name", "", { shouldValidate: true });
                                    }
                                  }}
                                >
                                  <SelectTrigger
                                    className={cn(fieldState.invalid && errorRing)}
                                  >
                                    <SelectValue placeholder="Selecione CANTEIRO CENTRAL ou CONTRATO VALE" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="CANTEIRO CENTRAL">CANTEIRO CENTRAL</SelectItem>
                                    <SelectItem value="CONTRATO VALE">CONTRATO VALE</SelectItem>
                                  </SelectContent>
                                </Select>
                              ) : (
                                <Input
                                  {...field}
                                  placeholder="Ex: Sala 101"
                                  className={cn(fieldState.invalid && errorRing)}
                                />
                              )}
                            </FormControl>
                            <FormMessage />
                            <ErrorArrow show={fieldState.invalid} />
                          </FormItem>
                        );
                      }}
                    />

                    {form.watch("location_unit") === "vale" &&
                      form.watch("location") === "CONTRATO VALE" && (
                        <FormField
                          control={form.control}
                          name="contract_name"
                          render={({ field, fieldState }) => (
                            <FormItem className="relative">
                              <FormLabel className="text-xs font-bold uppercase opacity-70">
                                Nome do Contrato <span className="text-destructive">*</span>
                              </FormLabel>
                              <FormControl>
                                <Input
                                  {...field}
                                  value={field.value || ""}
                                  placeholder="Ex: Contrato Manutenção Mina XYZ"
                                  className={cn(fieldState.invalid && errorRing)}
                                  aria-invalid={fieldState.invalid}
                                />
                              </FormControl>
                              <FormMessage />
                              <ErrorArrow show={fieldState.invalid} />
                            </FormItem>
                          )}
                        />
                      )}
                  </Card>
                </div>

                {(() => {
                  const submissionStatus: SubmissionStatus = createTicketMutation.isPending
                    ? "submitting"
                    : createTicketMutation.isError
                    ? "error"
                    : createTicketMutation.isSuccess
                    ? "success"
                    : "idle";
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <div className="flex items-center gap-3">
                        <DraftStatusBadge
                          status={attachmentsDraftStatus}
                          labels={{
                            saving: "Salvando anexos...",
                            saved: "Anexos no rascunho",
                            idle: "",
                          }}
                        />
                        <SubmissionStatusBadge status={submissionStatus} />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleDiscardLiveDraft}
                        disabled={createTicketMutation.isPending}
                        className="text-xs text-muted-foreground hover:text-destructive"
                      >
                        Descartar rascunho
                      </Button>
                    </div>
                  );
                })()}

                <Button
                  type="submit"
                  disabled={createTicketMutation.isPending || hasPendingEvaluation}
                  className={cn(
                    "w-full h-16 btn-3d-ai text-xl font-black transition-all",
                    hasPendingEvaluation && "opacity-50 grayscale cursor-not-allowed"
                  )}
                  onClick={(e) => {
                    if (hasPendingEvaluation) {
                      e.preventDefault();
                      toast.error(`Avaliação pendente: Antes de abrir um novo chamado, avalie o atendimento concluído do chamado #${(window as any)._pendingTicketNumber || ''}.`, {
                        action: {
                          label: "Avaliar chamado agora",
                          onClick: () => navigate(`/chamados/${lastClosedTicketId}`)
                        },
                        duration: 8000
                      });
                    }
                  }}
                >
                  {createTicketMutation.isPending ? (
                    <RefreshCw className="animate-spin" />
                  ) : hasPendingEvaluation ? (
                    "BLOQUEADO — AVALIAÇÃO PENDENTE"
                  ) : (
                    "ENVIAR CHAMADO"
                  )}
                </Button>
              </form>
            </Form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
