import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [showAIPrompt, setShowAIPrompt] = useState(true);
  const [pendingEvaluation, setPendingEvaluation] = useState<any>(null);
  const { draft, saveDraft, discardDraft } = useFormDraft<Partial<TicketFormValues>>("new_ticket", {});
  const [showDraftDialog, setShowDraftDialog] = useState(false);
  const [viewTicketId, setViewTicketId] = useState<string | null>(null);

  const form = useForm<TicketFormValues>({
    resolver: zodResolver(ticketSchema),
    defaultValues: {
      title: "",
      problem_description: "",
      problem_cause: "",
      desired_solution: "",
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
    const { data } = await supabase
      .from("tickets")
      .select("id, ticket_number, title")
      .eq("user_id", user.id)
      .in("status", ["resolvido", "fechado"])
      .order("created_at", { ascending: false });

    if (data && data.length > 0) {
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

  useEffect(() => { checkPendingEvaluation(); }, [user]);

  const handleRestoreDraft = () => {
    if (draft) {
      form.reset({ ...form.getValues(), ...draft });
      setShowForm(true);
      setShowAIPrompt(false);
    }
    setShowDraftDialog(false);
  };

  useEffect(() => {
    if (draft && Object.keys(draft).length > 0 && !showForm) {
      setShowDraftDialog(true);
    }
  }, []);

  useEffect(() => {
    const subscription = form.watch((value) => saveDraft(value as Partial<TicketFormValues>));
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

  const selectedCategory = form.watch("category_id");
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

  const createTicketMutation = useMutation({
    mutationFn: async (values: TicketFormValues) => {
      if (!user) throw new Error("Usuário não autenticado");

      const fullDescription = `
RELATO DO PROBLEMA:
${values.problem_description}

CAUSA:
${values.problem_cause}

DESEJO:
${values.desired_solution}
`;

      const { data, error } = await supabase.rpc("create_ticket_with_notification", {
        p_title: values.title,
        p_description: fullDescription,
        p_category_id: values.category_id,
        p_subcategory_id: values.subcategory_id,
        p_urgency: values.urgency,
        p_impact: values.impact,
        p_user_id: user.id,
        p_location: values.location || null,
        p_tried_solutions: values.tried_solutions || null,
        p_requester_full_name: values.full_name,
        p_requester_job_title: values.job_title,
        p_requester_phone: values.phone
      });

      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      toast.success("Chamado aberto com sucesso!");
      
      // Invalidação imediata de queries relacionadas
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-metrics"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      
      discardDraft();
      navigate("/chamados");
    },
    onError: (error: any) => toast.error("Erro ao abrir chamado: " + error.message),
  });

  const handleAIApproval = (data: { title: string; description: string }) => {
    form.setValue("title", data.title);
    // When coming from AI, we'll put the description in the first field and let user split it
    form.setValue("problem_description", data.description);
    setShowForm(true);
    toast.info("Formulário liberado. Por favor, preencha os detalhes.");
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12 relative">
      <Dialog open={showDraftDialog} onOpenChange={setShowDraftDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Encontramos um rascunho</DialogTitle>
            <DialogDescription>Deseja continuar de onde parou?</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={() => { discardDraft(); setShowDraftDialog(false); }}>Descartar</Button>
            <Button onClick={handleRestoreDraft}>Continuar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
          <motion.div key="ai-prompt" className="flex flex-col items-center justify-center space-y-8 py-12">
            <div className="bg-primary/10 p-6 rounded-full"><Bot className="h-16 w-16 text-primary animate-bounce" /></div>
            <div className="text-center space-y-4 max-w-lg">
              <h2 className="text-2xl font-black uppercase tracking-tight">Converse com a IA antes de abrir o chamado</h2>
              <p className="text-muted-foreground font-medium italic">Nosso assistente pode resolver seu problema instantaneamente.</p>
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
                onClick={() => { setShowAIPrompt(false); setShowForm(true); }}
              >
                Abrir chamado direto
              </Button>
            </div>
          </motion.div>
        ) : !showForm ? (
          <motion.div key="ai-step" className="space-y-6">
             <Alert className="bg-primary/5 border-primary/20 glass-card">
              <Sparkles className="h-5 w-5 text-primary" />
              <AlertTitle className="text-primary font-bold">Fluxo Inteligente de Atendimento</AlertTitle>
              <AlertDescription className="text-sm font-medium opacity-80">
                Para garantir a melhor solução, converse primeiro com nosso Assistente Técnico.
              </AlertDescription>
            </Alert>
            <TicketAIConsultant onApproval={handleAIApproval} />
          </motion.div>
        ) : (
          <motion.div key="form-step">
            <Form {...form}>
              <form onSubmit={form.handleSubmit((v) => createTicketMutation.mutate(v))} className="space-y-8">
                <Card className="glass-card overflow-hidden border-none shadow-xl">
                  <div className="h-2 bg-gradient-to-r from-facom-orange via-facom-yellow to-facom-blue" />
                  <CardHeader>
                    <CardTitle className="flex items-center gap-3 text-xl font-bold"><Users className="h-6 w-6 text-primary" /> Solicitante</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <FormField control={form.control} name="full_name" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase opacity-70">Nome Completo</FormLabel>
                          <FormControl><Input {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="job_title" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase opacity-70">Cargo</FormLabel>
                          <FormControl><Input {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="phone" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase opacity-70">Telefone</FormLabel>
                          <FormControl><Input {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </div>
                  </CardContent>
                </Card>

                <Card className="glass-card border-none shadow-xl">
                  <CardHeader>
                    <CardTitle className="text-xl font-bold flex items-center gap-3"><AlertCircle className="h-6 w-6 text-primary" /> Detalhes da Ocorrência</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <FormField control={form.control} name="title" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-bold uppercase opacity-70">Título / Assunto</FormLabel>
                        <FormControl><Input {...field} placeholder="Ex: Sem acesso ao sistema" /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                       <FormField control={form.control} name="category_id" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase opacity-70">Categoria</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl><SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger></FormControl>
                            <SelectContent>
                              {categories?.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="subcategory_id" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase opacity-70">Subcategoria</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value} disabled={!selectedCategory}>
                            <FormControl><SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger></FormControl>
                            <SelectContent>
                              {subcategories?.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </div>

                    <FormField
                      control={form.control}
                      name="problem_description"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase text-primary">Relate o problema ou sugestão</FormLabel>
                          <FormDescription className="text-[10px] uppercase font-bold opacity-70">
                            Mínimo de 3 palavras para um relato detalhado.
                          </FormDescription>
                          <FormControl>
                            <Textarea 
                              {...field} 
                              placeholder="Descreva aqui o que está acontecendo..."
                              className="min-h-[100px] bg-background/50 border-primary/10 focus:border-primary/30 transition-all rounded-xl resize-none"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="problem_cause"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase text-primary">O que causa o problema?</FormLabel>
                          <FormDescription className="text-[10px] uppercase font-bold opacity-70">
                            Mínimo de 3 palavras explicando a causa.
                          </FormDescription>
                          <FormControl>
                            <Textarea 
                              {...field} 
                              placeholder="Explique o que você acha que está causando isso..."
                              className="min-h-[80px] bg-background/50 border-primary/10 focus:border-primary/30 transition-all rounded-xl resize-none"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="desired_solution"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase text-primary">Como gostaria que fosse?</FormLabel>
                          <FormDescription className="text-[10px] uppercase font-bold opacity-70">
                            Mínimo de 3 palavras sobre a solução desejada.
                          </FormDescription>
                          <FormControl>
                            <Textarea 
                              {...field} 
                              placeholder="Descreva a solução ou o comportamento esperado..."
                              className="min-h-[80px] bg-background/50 border-primary/10 focus:border-primary/30 transition-all rounded-xl resize-none"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="problem_cause"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase text-primary">O que causa o problema</FormLabel>
                          <FormControl>
                            <Textarea 
                              {...field} 
                              className="min-h-[100px]" 
                              placeholder="O que você acha que desencadeia isso? (mínimo 3 palavras)" 
                            />
                          </FormControl>
                          <FormDescription className="text-[10px] font-bold">Obrigatório informar pelo menos 3 palavras.</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="desired_solution"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase text-primary">Como gostaria que fosse</FormLabel>
                          <FormControl>
                            <Textarea 
                              {...field} 
                              className="min-h-[100px]" 
                              placeholder="Qual o resultado esperado? (mínimo 3 palavras)" 
                            />
                          </FormControl>
                          <FormDescription className="text-[10px] font-bold">Obrigatório informar pelo menos 3 palavras.</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </CardContent>
                </Card>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                   <Card className="glass-card p-6">
                    <FormField control={form.control} name="urgency" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-bold uppercase opacity-70">Urgência</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                          <SelectContent>
                            <SelectItem value="baixa">Baixa</SelectItem>
                            <SelectItem value="media">Média</SelectItem>
                            <SelectItem value="alta">Alta</SelectItem>
                            <SelectItem value="critica">Crítica</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )} />
                  </Card>
                  <Card className="glass-card p-6">
                     <FormField control={form.control} name="location" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-bold uppercase opacity-70">Localização</FormLabel>
                        <FormControl><Input {...field} placeholder="Ex: Sala 101" /></FormControl>
                      </FormItem>
                    )} />
                  </Card>
                </div>

                <Button 
                  type="submit" 
                  disabled={createTicketMutation.isPending}
                  className="w-full h-16 btn-3d-ai text-xl font-black"
                >
                  {createTicketMutation.isPending ? <RefreshCw className="animate-spin" /> : "ENVIAR CHAMADO"}
                </Button>
              </form>
            </Form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
