import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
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
import { toast } from "sonner";
import { ArrowLeft, Send, Info, User } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useCurrentUser } from "@/hooks/use-current-user";

const ticketSchema = z.object({
  title: z.string().min(3, "Título deve ter pelo menos 3 caracteres"),
  description: z.string().min(10, "Descreva o problema com mais detalhes"),
  category_id: z.string({ required_error: "Selecione uma categoria" }),
  subcategory_id: z.string({ required_error: "Selecione uma subcategoria" }),
  urgency: z.enum(["baixa", "media", "alta", "critica"], { required_error: "Selecione a urgência" }),
  impact: z.enum(["baixo", "medio", "alto"], { required_error: "Selecione o impacto" }),
  location: z.string().optional(),
  tried_solutions: z.string().optional(),
  full_name: z.string().min(3, "Nome completo é obrigatório"),
  job_title: z.string().min(2, "Função/Cargo é obrigatória"),
  phone: z.string().min(8, "Telefone/Ramal é obrigatório"),
});

type TicketFormValues = z.infer<typeof ticketSchema>;

export const Route = createFileRoute("/tickets/new")({
  component: NewTicketPage,
});

function NewTicketPage() {
  const navigate = useNavigate();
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
      full_name: "",
      job_title: "",
      phone: "",
    },
  });

  useEffect(() => {
    if (user) {
      form.reset({
        ...form.getValues(),
        full_name: user.full_name || "",
        job_title: user.job_title || "",
        phone: user.phone || "",
      });
    }
  }, [user, form]);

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

  // Effect to auto-fill fields when subcategory changes
  const selectedSubcategoryId = form.watch("subcategory_id");
  useEffect(() => {
    if (selectedSubcategoryId && subcategories) {
      const sub = subcategories.find(s => s.id === selectedSubcategoryId);
      if (sub) {
        if (sub.priority_default) {
          form.setValue("urgency", sub.priority_default as any);
        }
        // If we had a group field in the form, we could set it here
      }
    }
  }, [selectedSubcategoryId, subcategories, form]);

  const createTicketMutation = useMutation({
    mutationFn: async (values: TicketFormValues) => {
      if (!user) throw new Error("Usuário não autenticado");

      // Save subject if new
      if (values.title) {
        await supabase.from("ticket_subjects").upsert({ subject: values.title }, { onConflict: 'subject' });
      }

      // Update profile if info changed
      if (values.full_name !== user.full_name || values.phone !== user.phone || values.job_title !== user.job_title) {
        await supabase.from("profiles").update({
          full_name: values.full_name,
          phone: values.phone,
          job_title: values.job_title
        }).eq("id", user.id);
      }

      // Calculate priority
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
          user_id: user.id,
          department_id: user.department_id,
          status: "novo",
          ticket_number: "TEMP-" + Date.now(),
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success("Chamado aberto com sucesso!");
      navigate({ to: "/tickets" });
    },
    onError: (error) => {
      console.error(error);
      toast.error("Erro ao abrir chamado. Tente novamente.");
    },
  });

  function onSubmit(values: TicketFormValues) {
    createTicketMutation.mutate(values);
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate({ to: "/tickets" })}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Novo Chamado</h1>
          <p className="text-muted-foreground">Preencha as informações abaixo para solicitar atendimento.</p>
        </div>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5 text-primary" /> Seus Dados
              </CardTitle>
              <CardDescription>Confirme suas informações de contato.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="full_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nome Completo *</FormLabel>
                      <FormControl>
                        <Input placeholder="Seu nome" {...field} />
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
                      <FormLabel>Função / Cargo *</FormLabel>
                      <FormControl>
                        <Input placeholder="Sua função" {...field} />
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
                      <FormLabel>Telefone / Ramal *</FormLabel>
                      <FormControl>
                        <Input placeholder="(00) 00000-0000" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Detalhes do Chamado</CardTitle>
              <CardDescription>O que está acontecendo?</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Título / Assunto *</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Input 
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="category_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Categoria *</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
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
                      <FormLabel>Subcategoria *</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        defaultValue={field.value}
                        disabled={!selectedCategory}
                      >
                        <FormControl>
                          <SelectTrigger>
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
                    <FormLabel>Descrição Detalhada *</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Descreva o problema com detalhes..." 
                        className="min-h-[120px]"
                        {...field} 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Urgência e Impacto</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="urgency"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Urgência *</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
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
                      <FormLabel>Impacto *</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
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

            <Card>
              <CardHeader>
                <CardTitle>Detalhes Adicionais</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="location"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Localização / Sala</FormLabel>
                      <FormControl><Input placeholder="Ex: Bloco A, Sala 203" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="tried_solutions"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>O que você já tentou?</FormLabel>
                      <FormControl><Input placeholder="Ex: Reiniciei o computador" {...field} /></FormControl>
                      <FormMessage />
                      <FormDescription>Isso ajuda o técnico a resolver mais rápido.</FormDescription>
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>
          </div>

          <Alert className="bg-blue-50 border-blue-200">
            <Info className="h-4 w-4 text-blue-600" />
            <AlertTitle className="text-blue-800">Dica de Atendimento</AlertTitle>
            <AlertDescription className="text-blue-700">
              Campos marcados com * são obrigatórios.
            </AlertDescription>
          </Alert>

          <div className="flex justify-end gap-3">
            <Button variant="outline" type="button" onClick={() => navigate({ to: "/tickets" })}>Cancelar</Button>
            <Button type="submit" disabled={createTicketMutation.isPending}>
              {createTicketMutation.isPending ? "Enviando..." : (
                <>
                  <Send className="mr-2 h-4 w-4" /> Abrir Chamado
                </>
              )}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}