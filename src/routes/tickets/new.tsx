import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { emailService } from "@/utils/emailService";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { 
  Form, 
  FormControl, 
  FormField, 
  FormItem, 
  FormLabel, 
  FormMessage,
  FormDescription
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { ArrowLeft, Send, Info, User, Bot, Sparkles, AlertCircle, RefreshCw, Users } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useCurrentUser } from "@/hooks/use-current-user";
import { browserNotifications } from "@/utils/browserNotifications";
import { TicketAIConsultant } from "@/components/tickets/TicketAIConsultant";
import { TicketEvaluationForm } from "@/components/tickets/TicketEvaluationForm";
import { motion, AnimatePresence } from "framer-motion";
import { useFormDraft } from "@/hooks/use-persistence";
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

const threeWordsValidator = (val: string) => {
  if (!val) return false;
  const words = val.trim().split(/\s+/).filter(word => word.length > 0);
  return words.length >= 3;
};

const ticketSchema = z.object({
  title: z.string().min(3, "Título deve ter pelo menos 3 caracteres"),
  problem_description: z.string().refine(threeWordsValidator, "Informe pelo menos 3 palavras sobre o problema ou sugestão"),
  problem_cause: z.string().refine(threeWordsValidator, "Informe pelo menos 3 palavras sobre o que causa o problema"),
  desired_solution: z.string().refine(threeWordsValidator, "Informe pelo menos 3 palavras sobre como gostaria que fosse"),
  category_id: z.string({ required_error: "Selecione uma categoria" }),
  subcategory_id: z.string({ required_error: "Selecione uma subcategoria" }),
  urgency: z.enum(["baixa", "media", "alta", "critica"], { required_error: "Selecione a urgência" }),
  impact: z.enum(["baixo", "medio", "alto"], { required_error: "Selecione o impacto" }),
  location: z.string().optional(),
  tried_solutions: z.string().optional(),
  requester_type: z.enum(["self", "other"]),
  full_name: z.string().min(3, "Nome completo é obrigatório"),
  job_title: z.string().min(2, "Função/Cargo é obrigatória"),
  phone: z.string().min(8, "Telefone/Ramal é obrigatório"),
  requester_email: z.string().email("E-mail inválido").optional().or(z.literal("")),
});

type TicketFormValues = z.infer<typeof ticketSchema>;

export default function NewTicketPage() {
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const [showForm, setShowForm] = useState(false);
  const [showAIPrompt, setShowAIPrompt] = useState(true);
  const [pendingEvaluation, setPendingEvaluation] = useState<any>(null);
  const { draft, saveDraft, discardDraft } = useFormDraft<Partial<TicketFormValues>>("new_ticket", {});
  const [showDraftDialog, setShowDraftDialog] = useState(false);
  const [viewTicketId, setViewTicketId] = useState<string | null>(null);

  const { data: viewTicketData } = useQuery({
    queryKey: ["ticket_preview", viewTicketId],
    queryFn: async () => {
      if (!viewTicketId) return null;
      const { data, error } = await supabase
        .from("tickets")
        .select(`
          *,
          category:ticket_categories(name),
          subcategory:ticket_subcategories(name)
        `)
        .eq("id", viewTicketId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!viewTicketId,
  });

  const checkPendingEvaluation = async () => {
    if (!user) return;
    
    const { data, error } = await supabase
      .from("tickets")
      .select("id, ticket_number, title")
      .eq("user_id", user.id)
      .in("status", ["resolvido", "fechado"])
      .order("created_at", { ascending: false });

    if (data && data.length > 0) {
      // Procurar o primeiro que não tem avaliação
      for (const ticket of data) {
        const { data: evalData } = await supabase
          .from("ticket_evaluations")
          .select("id")
          .eq("ticket_id", ticket.id)
          .maybeSingle();
        
        if (!evalData) {
          setPendingEvaluation(ticket);
          return;
        }
      }
    }
    setPendingEvaluation(null);
  };

  useEffect(() => {
    checkPendingEvaluation();
  }, [user]);
  
  const form = useForm<TicketFormValues>({
    resolver: zodResolver(ticketSchema),
    defaultValues: {
      title: "",
      description: "",
      urgency: "media",
      impact: "medio",
      location: "",
      tried_solutions: "",
      requester_type: "self",
      full_name: "",
      job_title: "",
      phone: "",
      requester_email: "",
    },
  });

  useEffect(() => {
    if (draft && Object.keys(draft).length > 0 && !showForm) {
      setShowDraftDialog(true);
    }
  }, []);

  const handleRestoreDraft = () => {
    if (draft) {
      form.reset({
        ...form.getValues(),
        ...draft
      });
      setShowForm(true);
      setShowAIPrompt(false);
    }
    setShowDraftDialog(false);
  };

  useEffect(() => {
    const subscription = form.watch((value) => {
      saveDraft(value as Partial<TicketFormValues>);
    });
    return () => subscription.unsubscribe();
  }, [form.watch, saveDraft]);

  useEffect(() => {
    if (user && !draft) {
      form.reset({
        ...form.getValues(),
        full_name: user.full_name || "",
        job_title: user.job_title || "",
        phone: user.phone || "",
      });
    }
  }, [user, form, draft]);

  const { data: subjects } = useQuery({
    queryKey: ["ticket_subjects"],
    queryFn: async () => {
      const { data, error } = await supabase.from("ticket_subjects").select("subject");
      if (error) throw error;
      return data;
    },
  });

  const selectedCategory = form.watch("category_id");

  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ticket_categories")
        .select("*")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  const { data: subcategories } = useQuery({
    queryKey: ["subcategories", selectedCategory],
    queryFn: async () => {
      if (!selectedCategory) return [];
      const { data, error } = await supabase
        .from("ticket_subcategories")
        .select("*")
        .eq("category_id", selectedCategory)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCategory,
  });

  const selectedSubcategoryId = form.watch("subcategory_id");
  useEffect(() => {
    if (selectedSubcategoryId && subcategories) {
      const sub = subcategories.find(s => s.id === selectedSubcategoryId);
      if (sub) {
        if (sub.priority_default) {
          form.setValue("urgency", sub.priority_default as any);
        }
      }
    }
  }, [selectedSubcategoryId, subcategories, form]);

  const createTicketMutation = useMutation({
    mutationFn: async (values: TicketFormValues) => {
      if (!user) throw new Error("Usuário não autenticado");

      let onBehalfOfId = null;
      if (values.requester_type === "other" && values.requester_email) {
        // Tentar encontrar o perfil pelo email
        const { data: profile } = await supabase
          .from("profiles")
          .select("id")
          .eq("email", values.requester_email)
          .maybeSingle();
        
        if (profile) {
          onBehalfOfId = profile.id;
        } else {
          toast.info("Usuário responsável não encontrado pelo e-mail informado. O chamado será aberto, mas sem vínculo automático de perfil.");
        }
      }

      if (values.title) {
        // Use try-catch for upserting subjects to prevent failure for non-admin users
        try {
          await supabase.from("ticket_subjects").upsert({ subject: values.title }, { onConflict: 'subject' });
        } catch (e) {
          console.warn("Could not upsert subject, continuing...", e);
        }
      }

      // Se estiver abrindo para si mesmo, pode atualizar o perfil
      if (values.requester_type === "self") {
        if (values.full_name !== user.full_name || values.phone !== user.phone || values.job_title !== user.job_title) {
          await supabase.from("profiles").update({
            full_name: values.full_name,
            phone: values.phone,
            job_title: values.job_title
          }).eq("id", user.id);
        }
      }

      let priority: "baixa" | "media" | "alta" | "critica" = "media";
      const u = values.urgency;
      const i = values.impact;
      
      if (u === "critica") priority = "critica";
      else if (u === "alta" && i === "alto") priority = "critica";
      else if (u === "alta" || i === "alto") priority = "alta";
      else if (u === "baixa" && i === "baixo") priority = "baixa";
      else priority = "media";

      const { data, error } = await supabase
        .from("tickets")
        .insert({
          title: values.title,
          description: values.description,
          category_id: values.category_id,
          subcategory_id: values.subcategory_id,
          urgency: values.urgency,
          impact: values.impact,
          priority,
          location: values.location,
          tried_solutions: values.tried_solutions,
          user_id: onBehalfOfId || user.id, // Se for on behalf, o owner é o outro usuário
          opened_by_id: user.id,
          on_behalf_of_id: onBehalfOfId,
          department_id: user.department_id,
          status: "novo",
          ticket_number: "CH-" + Math.floor(1000 + Math.random() * 9000),
          is_draft: false,
          // Guardar metadados do solicitante caso o perfil não exista ou para log
          rating_comment: values.requester_type === "other" ? `Solicitado por: ${values.full_name} (${values.requester_email})` : null
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (data: any, variables: TicketFormValues) => {
      toast.success("Chamado aberto com sucesso!");
      discardDraft();
      
      // Notificar navegador
      browserNotifications.notify("Chamado Aberto", `O chamado ${data?.ticket_number || ''} foi registrado com sucesso.`);
      
      // Enviar e-mail de abertura para o proprietário do chamado
      const recipientEmail = variables.requester_type === "other" && variables.requester_email 
        ? variables.requester_email 
        : user?.email;

      if (recipientEmail && data) {
        emailService.sendEmail({
          to: recipientEmail,
          type: "novo_chamado_aberto",
          ticket_number: data.ticket_number,
          ticket_title: data.title,
          category: categories?.find(c => c.id === variables.category_id)?.name,
          priority: data.priority,
          related_ticket_id: data.id,
          related_user_id: data.user_id,
          requester_name: variables.full_name
        }).then();
      }
      
      navigate("/chamados");
    },
    onError: (error: any) => {
      console.error(error);
      const message = error.message?.includes('pendente de avaliação') 
        ? error.message 
        : "Erro ao abrir chamado. Tente novamente.";
      toast.error(message);
    },
  });

  const handleAIApproval = (data: { title: string; description: string }) => {
    if (pendingEvaluation) {
      toast.error("Você possui um chamado pendente de avaliação. Por favor, avalie antes de abrir um novo.");
      return;
    }
    form.setValue("title", data.title);
    // Não preenchemos a descrição automaticamente conforme solicitado
    form.setValue("description", ""); 
    setShowForm(true);
    toast.info("Formulário liberado. Por favor, preencha a descrição manualmente.");
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12 relative">
      <Dialog open={showDraftDialog} onOpenChange={setShowDraftDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Encontramos um rascunho</DialogTitle>
            <DialogDescription>
              Deseja continuar preenchendo o chamado que você começou anteriormente?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={() => { discardDraft(); setShowDraftDialog(false); }}>
              Descartar
            </Button>
            <Button onClick={handleRestoreDraft}>
              Continuar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!viewTicketId} onOpenChange={(open) => !open && setViewTicketId(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto border-none glass-card shadow-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-2xl font-black uppercase tracking-tight">
              <Info className="h-6 w-6 text-primary" />
              Detalhes do Chamado
            </DialogTitle>
            <DialogDescription className="font-bold text-xs uppercase tracking-widest opacity-70">
              Informações do chamado sendo avaliado
            </DialogDescription>
          </DialogHeader>
          
          {viewTicketData ? (
            <div className="space-y-6 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-widest opacity-50">Número</p>
                  <p className="text-lg font-bold text-primary">{viewTicketData.ticket_number}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-widest opacity-50">Data de Abertura</p>
                  <p className="text-sm font-medium">{new Date(viewTicketData.created_at).toLocaleDateString('pt-BR')}</p>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-[10px] font-black uppercase tracking-widest opacity-50">Assunto</p>
                <p className="text-md font-bold leading-tight">{viewTicketData.title}</p>
              </div>

              <div className="space-y-1">
                <p className="text-[10px] font-black uppercase tracking-widest opacity-50">Descrição do Problema</p>
                <div className="bg-muted/30 p-4 rounded-xl text-sm leading-relaxed border border-primary/5">
                  {viewTicketData.description}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-widest opacity-50">Categoria</p>
                  <p className="text-xs font-bold bg-primary/5 text-primary px-2 py-1 rounded inline-block">
                    {viewTicketData.category?.name}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-widest opacity-50">Subcategoria</p>
                  <p className="text-xs font-bold bg-primary/5 text-primary px-2 py-1 rounded inline-block">
                    {viewTicketData.subcategory?.name}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 gap-4">
              <RefreshCw className="h-8 w-8 text-primary animate-spin" />
              <p className="text-sm font-bold uppercase tracking-widest opacity-50">Carregando detalhes...</p>
            </div>
          )}
          
          <DialogFooter>
            <Button className="w-full font-black uppercase tracking-widest h-12" onClick={() => setViewTicketId(null)}>
              Fechar Visualização
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AnimatePresence>
        {pendingEvaluation && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-background/80 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div className="max-w-md w-full">
              <TicketEvaluationForm 
                ticketId={pendingEvaluation.id} 
                onSuccess={() => {
                  setPendingEvaluation(null);
                  checkPendingEvaluation();
                }} 
              />
              <div className="mt-8 p-6 rounded-2xl border-8 animate-rotating-light-border bg-background/95 backdrop-blur-xl flex flex-col items-center justify-center gap-3 shadow-[0_0_30px_rgba(233,117,36,0.3)] min-w-[200px]">
                <p className="text-center text-sm font-black uppercase tracking-tighter flex items-center gap-2 flex-wrap justify-center relative z-10">
                  <span className="text-foreground">⚠️ AVALIAÇÃO OBRIGATÓRIA:</span>
                  <span className="text-primary whitespace-nowrap">Nº CHAMADO:</span>
                  <button 
                    onClick={() => setViewTicketId(pendingEvaluation.id)}
                    className="bg-primary/20 px-4 py-2 rounded-lg text-primary hover:bg-primary/30 transition-all font-black animate-flash-text border-2 border-primary shadow-[0_0_15px_var(--primary)] cursor-pointer"
                  >
                    {pendingEvaluation.ticket_number.replace('CH-', '')}
                  </button>
                </p>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em] opacity-60">Clique no número para visualizar o chamado</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between"
      >
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" className="rounded-full hover:bg-primary/10" onClick={() => navigate("/chamados")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight facom-text-shimmer">Novo Chamado</h1>
            <p className="text-muted-foreground font-medium uppercase text-xs tracking-widest mt-1 opacity-70">Central de Serviços FACOM</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {showForm && (
            <Button 
              variant="outline" 
              className="rounded-xl border-primary/20 bg-primary/5 hover:bg-primary/10 font-bold"
              onClick={() => {
                setShowForm(false);
                setShowAIPrompt(false);
              }}
            >
              <Bot className="w-4 h-4 mr-2" /> Assistente Virtual
            </Button>
          )}
          {!showForm && (
             <Badge variant="outline" className="animate-pulse bg-primary/5 border-primary/20 text-primary px-3 py-1">
               <Bot className="w-3 h-3 mr-1" /> IA Ativa
             </Badge>
          )}
        </div>
      </motion.div>


      <AnimatePresence mode="wait">
        {showAIPrompt ? (
          <motion.div 
            key="ai-prompt"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center justify-center space-y-8 py-12"
          >
            <div className="bg-primary/10 p-6 rounded-full">
              <Bot className="h-16 w-16 text-primary animate-bounce" />
            </div>
            <div className="text-center space-y-4 max-w-lg">
              <h2 className="text-2xl font-black uppercase tracking-tight animate-flash-text animate-sweep-flash py-2 px-4 rounded-lg">
                <span className="text-4xl">DESEJA</span> FALAR COM O ASSISTENTE VIRTUAL?
              </h2>
              <p className="text-muted-foreground font-medium italic">
                Nosso assistente pode resolver seu problema instantaneamente ou ajudar a detalhar melhor seu chamado.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-8 w-full max-w-lg items-center">
              <div className="assistant-rotating-border-rect flex-1 w-full min-w-[200px] flex justify-center">
                <Button 
                  variant="default" 
                  size="lg" 
                  className="w-full h-20 font-black uppercase tracking-widest animate-sweep-flash bg-primary hover:bg-primary/90 shadow-[0_0_30px_rgba(233,117,36,0.6)] text-xl border-none"
                  onClick={() => setShowAIPrompt(false)}
                >
                  <Bot className="mr-3 h-8 w-8" />
                  <span>ASSISTENTE VIRTUAL</span>
                </Button>
              </div>

              <Button 
                variant="outline" 
                size="lg" 
                className="flex-1 h-20 font-bold uppercase tracking-widest border-primary/20 hover:bg-primary/5"
                onClick={() => {
                  setShowAIPrompt(false);
                  setShowForm(true);
                }}
              >
                Abrir chamado direto
              </Button>
            </div>

          </motion.div>
        ) : !showForm ? (
          <motion.div 
            key="ai-step"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05, filter: "blur(10px)" }}
            transition={{ duration: 0.4 }}
            className="space-y-6"
          >
            <Alert className="bg-primary/5 border-primary/20 glass-card">
              <Sparkles className="h-5 w-5 text-primary" />
              <AlertTitle className="text-primary font-bold">Fluxo Inteligente de Atendimento</AlertTitle>
              <AlertDescription className="text-sm font-medium opacity-80">
                Para garantir a melhor solução, converse primeiro com nosso Assistente Técnico. 
                Se ele não conseguir resolver agora, o formulário de chamado será liberado automaticamente.
              </AlertDescription>
            </Alert>
            
            <div className="flex justify-center py-8">
               <div className="w-full max-w-2xl">
                 <TicketAIConsultant onApproval={handleAIApproval} />
               </div>
            </div>
          </motion.div>
        ) : (
          <motion.div 
            key="form-step"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, type: "spring", damping: 20 }}
          >
            <Form {...form}>
              <form onSubmit={form.handleSubmit((v) => createTicketMutation.mutate(v))} className="space-y-8">
                <Card className="glass-card overflow-hidden border-none shadow-xl">
                  <div className="h-2 bg-gradient-to-r from-facom-orange via-facom-yellow to-facom-blue" />
                  <CardHeader className="pb-4">
                    <CardTitle className="flex items-center gap-3 text-xl font-bold">
                      <Users className="h-6 w-6 text-primary" /> Proprietário do Chamado
                    </CardTitle>
                    <CardDescription>Defina para quem este chamado está sendo aberto.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <FormField
                      control={form.control}
                      name="requester_type"
                      render={({ field }) => (
                        <FormItem className="space-y-3">
                          <FormControl>
                            <RadioGroup
                              onValueChange={field.onChange}
                              defaultValue={field.value}
                              className="grid grid-cols-1 md:grid-cols-2 gap-4"
                            >
                              <FormItem>
                                <FormLabel className="[&:has([data-state=checked])>div]:border-primary [&:has([data-state=checked])>div]:bg-primary/5 cursor-pointer">
                                  <FormControl>
                                    <RadioGroupItem value="self" className="sr-only" />
                                  </FormControl>
                                  <div className="flex items-center justify-between p-4 rounded-xl border-2 border-muted transition-all hover:bg-muted/50">
                                    <div className="flex items-center gap-3">
                                      <div className="bg-primary/10 p-2 rounded-lg text-primary">
                                        <User className="h-5 w-5" />
                                      </div>
                                      <div className="text-left">
                                        <p className="text-sm font-bold">Para Mim</p>
                                        <p className="text-[10px] opacity-60 uppercase">Sou o proprietário do chamado</p>
                                      </div>
                                    </div>
                                  </div>
                                </FormLabel>
                              </FormItem>
                              <FormItem>
                                <FormLabel className="[&:has([data-state=checked])>div]:border-primary [&:has([data-state=checked])>div]:bg-primary/5 cursor-pointer">
                                  <FormControl>
                                    <RadioGroupItem value="other" className="sr-only" />
                                  </FormControl>
                                  <div className="flex items-center justify-between p-4 rounded-xl border-2 border-muted transition-all hover:bg-muted/50">
                                    <div className="flex items-center gap-3">
                                      <div className="bg-orange-500/10 p-2 rounded-lg text-orange-500">
                                        <Users className="h-5 w-5" />
                                      </div>
                                      <div className="text-left">
                                        <p className="text-sm font-bold">Outro Usuário</p>
                                        <p className="text-[10px] opacity-60 uppercase">Abrindo para outra pessoa</p>
                                      </div>
                                    </div>
                                  </div>
                                </FormLabel>
                              </FormItem>
                            </RadioGroup>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-border/50">
                      <FormField
                        control={form.control}
                        name="full_name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider opacity-70">
                              {form.watch("requester_type") === "self" ? "Seu Nome" : "Nome do Proprietário"}
                            </FormLabel>
                            <FormControl>
                              <Input placeholder="Nome completo" className="h-11 bg-muted/50 border-transparent focus:bg-background transition-all" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="job_title"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider opacity-70">Função / Cargo</FormLabel>
                            <FormControl>
                              <Input className="h-11 bg-muted/50 border-transparent focus:bg-background transition-all" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="phone"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider opacity-70">Telefone / Ramal</FormLabel>
                            <FormControl>
                              <Input className="h-11 bg-muted/50 border-transparent focus:bg-background transition-all" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-6">
                      <FormField
                        control={form.control}
                        name="requester_email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider opacity-70">
                              {form.watch("requester_type") === "self" ? "Seu E-mail (Opcional)" : "E-mail do Proprietário (Obrigatório)"}
                            </FormLabel>
                            <FormControl>
                              <Input 
                                placeholder="usuario@facom.com.br" 
                                className="h-11 bg-muted/50 border-transparent focus:bg-background transition-all" 
                                {...field} 
                                required={form.watch("requester_type") === "other"}
                              />
                            </FormControl>
                            <FormDescription className="text-[10px] uppercase font-bold tracking-tighter opacity-50">
                              As notificações de andamento serão enviadas para este endereço.
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card className="glass-card border-none shadow-xl">
                  <CardHeader>
                    <CardTitle className="text-xl font-bold flex items-center gap-3">
                      <AlertCircle className="h-6 w-6 text-primary" /> Detalhes da Ocorrência
                    </CardTitle>
                    <CardDescription>Relate os detalhes técnicos do problema.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <FormField
                      control={form.control}
                      name="title"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase tracking-wider opacity-70">Título / Assunto</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Input 
                                className="h-12 bg-muted/50 border-transparent focus:bg-background transition-all font-semibold"
                                placeholder="Ex: Problema no acesso ao e-mail" 
                                {...field} 
                                list="subjects-list"
                              />
                              <datalist id="subjects-list">
                                {subjects?.map((s: any) => (
                                  <option key={s.subject} value={s.subject} />
                                ))}
                              </datalist>
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <FormField
                        control={form.control}
                        name="category_id"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider opacity-70">Categoria</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl>
                                <SelectTrigger className="h-11 bg-muted/50 border-transparent">
                                  <SelectValue placeholder="Selecione uma categoria" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {categories?.map((cat) => (
                                  <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="subcategory_id"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider opacity-70">Subcategoria</FormLabel>
                            <Select 
                              onValueChange={field.onChange} 
                              defaultValue={field.value}
                              disabled={!selectedCategory}
                            >
                              <FormControl>
                                <SelectTrigger className="h-11 bg-muted/50 border-transparent">
                                  <SelectValue placeholder={selectedCategory ? "Selecione uma subcategoria" : "Selecione uma categoria primeiro"} />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {subcategories?.map((sub) => (
                                  <SelectItem key={sub.id} value={sub.id}>{sub.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <FormField
                      control={form.control}
                      name="description"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase tracking-wider opacity-70">Relato Técnico (Resumo da IA)</FormLabel>
                          <FormControl>
                            <Textarea 
                              placeholder="Descreva o problema com detalhes..." 
                              className="min-h-[150px] bg-muted/50 border-transparent focus:bg-background transition-all leading-relaxed"
                              {...field} 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </CardContent>
                </Card>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <Card className="glass-card border-none shadow-lg">
                    <CardHeader>
                      <CardTitle className="text-lg font-bold">Urgência e Impacto</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <FormField
                        control={form.control}
                        name="urgency"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider opacity-70">Urgência</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl>
                                <SelectTrigger className="h-11 bg-muted/50 border-transparent"><SelectValue placeholder="Selecione" /></SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="baixa">Baixa - Pode esperar</SelectItem>
                                <SelectItem value="media">Média - Preciso logo</SelectItem>
                                <SelectItem value="alta">Alta - Crítico para o trabalho</SelectItem>
                                <SelectItem value="critica">Crítica - Emergência total</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="impact"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider opacity-70">Impacto</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl>
                                <SelectTrigger className="h-11 bg-muted/50 border-transparent"><SelectValue placeholder="Selecione" /></SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="baixo">Baixo - Só eu sou afetado</SelectItem>
                                <SelectItem value="medio">Médio - Meu setor é afetado</SelectItem>
                                <SelectItem value="alto">Alto - Toda a empresa é afetada</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </CardContent>
                  </Card>

                  <Card className="glass-card border-none shadow-lg">
                    <CardHeader>
                      <CardTitle className="text-lg font-bold">Ambiente</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <FormField
                        control={form.control}
                        name="location"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider opacity-70">Localização / Sala</FormLabel>
                            <FormControl><Input className="h-11 bg-muted/50 border-transparent" placeholder="Ex: Bloco A, Sala 203" {...field} /></FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="tried_solutions"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider opacity-70">Soluções Tentadas</FormLabel>
                            <FormControl><Input className="h-11 bg-muted/50 border-transparent" placeholder="Ex: Reiniciei o computador" {...field} /></FormControl>
                            <FormMessage />
                            <FormDescription className="text-[10px] uppercase font-bold tracking-tighter opacity-50">Ajuda o técnico na triagem rápida.</FormDescription>
                          </FormItem>
                        )}
                      />
                    </CardContent>
                  </Card>
                </div>

                <div className="flex flex-col md:flex-row items-center justify-between gap-6 p-6 bg-primary/5 rounded-3xl border border-primary/10">
                  <div className="flex items-center gap-3">
                    <div className="bg-primary/20 p-2 rounded-full">
                      <Info className="h-5 w-5 text-primary" />
                    </div>
                    <p className="text-sm font-medium text-primary">Ao clicar em abrir, seu chamado será enviado para a fila técnica.</p>
                  </div>
                  <div className="flex gap-4 w-full md:w-auto">
                    <Button variant="outline" type="button" className="h-14 px-8 rounded-2xl flex-1" onClick={() => setShowForm(false)}>Voltar para IA</Button>
                    <Button 
                      type="submit" 
                      disabled={createTicketMutation.isPending}
                      className="h-14 px-10 rounded-2xl btn-3d-ai text-lg font-bold flex-1"
                    >
                      {createTicketMutation.isPending ? "Processando..." : (
                        <>
                          <Send className="mr-2 h-5 w-5" /> CONCLUIR E ABRIR
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </form>
            </Form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}