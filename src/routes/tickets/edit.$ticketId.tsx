import { useNavigate, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatTicketNumber } from "@/lib/utils";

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
import { ArrowLeft, Save, Info, User, AlertCircle } from "lucide-react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useLiveAutosave, clearLiveAutosave } from "@/hooks/use-live-autosave";
import { DraftStatusBadge } from "@/components/ui/draft-status";
import { SubmissionStatusBadge, type SubmissionStatus } from "@/components/ui/submission-status";
import { motion } from "framer-motion";

const ticketSchema = z.object({
  title: z.string().min(3, "Título deve ter pelo menos 3 caracteres"),
  description: z.string().min(10, "Descreva o problema com mais detalhes"),
  category_id: z.string({ required_error: "Selecione uma categoria" }),
  subcategory_id: z.string({ required_error: "Selecione uma subcategoria" }),
  urgency: z.enum(["baixa", "media", "alta", "critica"], { required_error: "Selecione a urgência" }),
  impact: z.enum(["baixo", "medio", "alto"], { required_error: "Selecione o impacto" }),
  location: z.string().optional(),
  tried_solutions: z.string().optional(),
});

type TicketFormValues = z.infer<typeof ticketSchema>;

export default function EditTicketPage() {
  const { ticketId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  
  const form = useForm<TicketFormValues>({
    resolver: zodResolver(ticketSchema),
    defaultValues: {
      title: "",
      description: "",
      urgency: "media",
      impact: "medio",
      location: "",
      tried_solutions: "",
    },
  });

  const { data: ticket, isLoading: isLoadingTicket } = useQuery({
    queryKey: ["ticket", ticketId as string],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tickets")
        .select("*")
        .eq("id", ticketId as string)
        .single();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (ticket) {
      form.reset({
        title: ticket.title || "",
        description: ticket.description || "",
        category_id: ticket.category_id || "",
        subcategory_id: ticket.subcategory_id || "",
        urgency: (ticket.urgency as any) || "media",
        impact: (ticket.impact as any) || "medio",
        location: ticket.location || "",
        tried_solutions: ticket.tried_solutions || "",
      });
    }
  }, [ticket, form]);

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

  const isLocked = ticket?.status === "fechado" || ticket?.status === "cancelado";

  const updateTicketMutation = useMutation({
    mutationFn: async (values: TicketFormValues) => {
      if (isLocked) {
        throw new Error("Este chamado está fechado e não pode mais ser alterado.");
      }
      let priority: "baixa" | "media" | "alta" | "critica" = "media";
      const u = values.urgency;
      const i = values.impact;
      
      if (u === "critica") priority = "critica";
      else if (u === "alta" && i === "alto") priority = "critica";
      else if (u === "alta" || i === "alto") priority = "alta";
      else if (u === "baixa" && i === "baixo") priority = "baixa";
      else priority = "media";

      const { error } = await supabase
        .from("tickets")
        .update({
          title: values.title,
          description: values.description,
          category_id: values.category_id,
          subcategory_id: values.subcategory_id,
          urgency: values.urgency,
          impact: values.impact,
          priority,
          location: values.location,
          tried_solutions: values.tried_solutions,
        })
        .eq("id", ticketId as string);

      if (error) throw error;

      // O e-mail de alteração é enfileirado pelo backend após salvar o chamado,
      // usando o domínio verificado e deduplicação por evento.
    },
    onSuccess: (_data, values) => {
      toast.success("Chamado atualizado com sucesso!");
      clearLiveAutosave(autosaveScope, autosaveUserId, "title", "description");

      // Atualização parcial: aplica o patch apenas na linha alterada, sem
      // recarregar a lista/kanban inteira e sem navegar (o usuário permanece
      // na tela de edição e vê o toast de sucesso).
      const patch: Record<string, any> = {
        title: values.title,
        description: values.description,
        category_id: values.category_id,
        subcategory_id: values.subcategory_id,
        urgency: values.urgency,
        impact: values.impact,
        location: values.location,
        tried_solutions: values.tried_solutions,
      };
      queryClient.setQueriesData<{ data: any[]; count: number } | undefined>(
        { queryKey: ["tickets"] },
        (old) => {
          if (!old?.data) return old;
          let touched = false;
          const data = old.data.map((t: any) => {
            if (t.id !== ticketId) return t;
            touched = true;
            return { ...t, ...patch };
          });
          return touched ? { ...old, data } : old;
        },
      );
      // Refetch cirúrgico apenas do chamado editado.
      queryClient.invalidateQueries({ queryKey: ["ticket", ticketId] });
    },
    onError: (error: any) => {
      toast.error("Erro ao atualizar chamado: " + error.message);
    },
  });

  // Autosave por usuário, por chamado, com TTL de 24h.
  const autosaveScope = `edit_ticket::${ticketId ?? "unknown"}`;
  const autosaveUserId = user?.id ?? null;
  const watchedTitle = form.watch("title") || "";
  const watchedDescription = form.watch("description") || "";
  const titleDraftStatus = useLiveAutosave<string>(
    "title",
    watchedTitle,
    (v) => form.setValue("title", v, { shouldDirty: true }),
    { userId: autosaveUserId, scope: autosaveScope, enabled: !!ticketId && !isLocked },
  );
  const descriptionDraftStatus = useLiveAutosave<string>(
    "description",
    watchedDescription,
    (v) => form.setValue("description", v, { shouldDirty: true }),
    { userId: autosaveUserId, scope: autosaveScope, enabled: !!ticketId && !isLocked },
  );
  const submissionStatus: SubmissionStatus = updateTicketMutation.isPending
    ? "submitting"
    : updateTicketMutation.isError
    ? "error"
    : updateTicketMutation.isSuccess
    ? "success"
    : "idle";

  if (isLoadingTicket) return <div className="p-8 text-center">Carregando dados...</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate("/tickets")}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Alterar Chamado</h1>
          <p className="text-muted-foreground">{formatTicketNumber(ticket?.ticket_number)}</p>
        </div>
      </div>

      {isLocked && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 text-destructive p-4 text-sm font-medium">
          Este chamado está {ticket?.status === "cancelado" ? "cancelado" : "fechado"} e não pode mais ser alterado.
          Reabra o chamado para editá-lo.
        </div>
      )}

      <Form {...form}>
        <form onSubmit={form.handleSubmit((v) => updateTicketMutation.mutate(v))} className="space-y-8">
          <fieldset disabled={isLocked} className="space-y-8 contents">
          <Card className="shadow-xl border-none">
            <CardHeader>
              <CardTitle className="text-xl font-bold flex items-center gap-3">
                <AlertCircle className="h-6 w-6 text-primary" /> Detalhes da Ocorrência
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-2 flex-wrap">
                      <span>Título / Assunto</span>
                      <DraftStatusBadge status={titleDraftStatus} />
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="Ex: Problema no acesso ao e-mail" {...field} />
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
                      <FormLabel>Categoria</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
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
                      <FormLabel>Subcategoria</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        value={field.value}
                        disabled={!selectedCategory}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione uma subcategoria" />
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="urgency"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Urgência (Solicitante)</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="baixa">Baixa - Posso trabalhar</SelectItem>
                          <SelectItem value="media">Média - Trabalho com dificuldade</SelectItem>
                          <SelectItem value="alta">Alta - Não consigo trabalhar</SelectItem>
                          <SelectItem value="critica">Crítica - Setor parado / Urgente</SelectItem>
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
                      <FormLabel>Impacto</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="baixo">Baixo - Apenas eu</SelectItem>
                          <SelectItem value="medio">Médio - Algumas pessoas</SelectItem>
                          <SelectItem value="alto">Alto - Todo o setor/Unidade</SelectItem>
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
                    <FormLabel className="flex items-center gap-2 flex-wrap">
                      <span>Descrição Detalhada</span>
                      <DraftStatusBadge status={descriptionDraftStatus} />
                    </FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Descreva o problema com o máximo de detalhes possível..." 
                        className="min-h-[120px]" 
                        {...field} 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex items-center justify-between pt-2">
                <SubmissionStatusBadge status={submissionStatus} />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    clearLiveAutosave(autosaveScope, autosaveUserId, "title", "description");
                    if (ticket) {
                      form.reset({
                        title: ticket.title || "",
                        description: ticket.description || "",
                        category_id: ticket.category_id || "",
                        subcategory_id: ticket.subcategory_id || "",
                        urgency: (ticket.urgency as any) || "media",
                        impact: (ticket.impact as any) || "medio",
                        location: ticket.location || "",
                        tried_solutions: ticket.tried_solutions || "",
                      });
                    }
                    toast.success("Rascunho descartado.");
                  }}
                  disabled={updateTicketMutation.isPending || isLocked}
                  className="text-xs text-muted-foreground hover:text-destructive"
                >
                  Descartar rascunho
                </Button>
              </div>

              <div className="flex gap-4 pt-4">
                <Button 
                  type="button" 
                  variant="outline" 
                  className="flex-1"
                  onClick={() => navigate("/tickets")}
                >
                  Cancelar
                </Button>
                <Button 
                  type="submit" 
                  className="flex-1"
                  disabled={updateTicketMutation.isPending || isLocked}
                >
                  <Save className="mr-2 h-4 w-4" /> Salvar Alterações
                </Button>
              </div>
            </CardContent>
          </Card>
          </fieldset>
        </form>
      </Form>
    </div>
  );
}
