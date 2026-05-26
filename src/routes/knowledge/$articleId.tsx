import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { 
  ArrowLeft, 
  ThumbsUp, 
  ThumbsDown, 
  Eye, 
  Calendar, 
  User, 
  Tag,
  Share2,
  Printer
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import ReactMarkdown from "react-markdown";
import { toast } from "sonner";
import { useState } from "react";

export const Route = createFileRoute("/knowledge/$articleId")({
  component: KnowledgeArticlePage,
});

function KnowledgeArticlePage() {
  const { articleId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [voted, setVoted] = useState(false);

  const { data: article, isLoading } = useQuery({
    queryKey: ["knowledge_article", articleId],
    queryFn: async () => {
      // @ts-ignore - Increment view count
      await supabase.rpc('increment_article_views', { article_id: articleId });

      const { data, error } = await supabase
        .from("knowledge_articles")
        .select(`
          *,
          knowledge_categories (*),
          profiles (*)
        `)
        .eq("id", articleId)
        .single();

      if (error) throw error;
      return data;
    },
  });

  const voteMutation = useMutation({
    mutationFn: async (helpful: boolean) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Usuário não autenticado");

      const { error } = await supabase.from("article_feedback").insert({
        article_id: articleId,
        user_id: user.id,
        helpful
      });

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Obrigado pelo seu feedback!");
      setVoted(true);
      queryClient.invalidateQueries({ queryKey: ["knowledge_article", articleId] });
    },
    onError: () => {
      toast.error("Você já enviou feedback para este artigo ou ocorreu um erro.");
    }
  });

  if (isLoading) return <div className="p-8 text-center">Carregando artigo...</div>;
  if (!article) return <div className="p-8 text-center">Artigo não encontrado.</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/knowledge" })}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Voltar para a Base
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" size="icon">
            <Share2 className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <article className="space-y-6">
        <div className="space-y-4">
          <Badge variant="secondary" className="px-3 py-1 text-sm font-semibold uppercase tracking-wider">
            {article.knowledge_categories?.name}
          </Badge>
          <h1 className="text-4xl font-extrabold tracking-tight lg:text-5xl">
            {article.title}
          </h1>
          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground pt-2">
            <div className="flex items-center gap-1">
              <User className="h-4 w-4" /> {article.profiles?.full_name}
            </div>
            <div className="flex items-center gap-1">
              <Calendar className="h-4 w-4" /> {format(new Date(article.created_at), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
            </div>
            <div className="flex items-center gap-1">
              <Eye className="h-4 w-4" /> {article.views_count} visualizações
            </div>
          </div>
        </div>

        <Card>
          <CardContent className="pt-8 prose prose-slate dark:prose-invert max-w-none">
            <ReactMarkdown>{article.content}</ReactMarkdown>
          </CardContent>
          {article.tags && article.tags.length > 0 && (
            <CardFooter className="flex gap-2 flex-wrap border-t bg-muted/20">
              {article.tags.map(tag => (
                <div key={tag} className="flex items-center gap-1 bg-background px-2 py-1 rounded text-xs border">
                  <Tag className="h-3 w-3" /> {tag}
                </div>
              ))}
            </CardFooter>
          )}
        </Card>

        <section className="bg-primary/5 rounded-lg p-8 text-center space-y-4 border border-primary/10">
          <h3 className="font-semibold text-lg">Este artigo foi útil?</h3>
          <div className="flex justify-center gap-4">
            <Button 
              variant={voted ? "outline" : "default"} 
              disabled={voted}
              onClick={() => voteMutation.mutate(true)}
              className="gap-2"
            >
              <ThumbsUp className="h-4 w-4" /> Sim
            </Button>
            <Button 
              variant="outline" 
              disabled={voted}
              onClick={() => voteMutation.mutate(false)}
              className="gap-2"
            >
              <ThumbsDown className="h-4 w-4" /> Não
            </Button>
          </div>
          {voted && <p className="text-sm text-muted-foreground animate-in fade-in slide-in-from-top-2">Feedback enviado com sucesso!</p>}
        </section>
      </article>
    </div>
  );
}
