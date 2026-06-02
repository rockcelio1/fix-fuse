import { useNavigate, useParams } from "react-router-dom";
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
  Printer,
  Pencil,
  Save,
  X,
  Trash2,
  CheckCircle2,
  Clock,
  Archive,
  AlertCircle
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { useState, useEffect } from "react";
import { useCurrentUser } from "@/hooks/use-current-user";
import DOMPurify from "dompurify";
import { ArticleEditor } from "@/components/knowledge/ArticleEditor";
import { CommentSection } from "@/components/knowledge/CommentSection";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function KnowledgeArticlePage() {
  const { articleId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { role, user: currentUser } = useCurrentUser();
  const [voted, setVoted] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editStatus, setEditStatus] = useState("published");

  const isAdmin = role === "administrador" || role === "coordenador";

  const { data: article, isLoading } = useQuery({
    queryKey: ["knowledge_article", articleId as string],
    queryFn: async () => {
      // @ts-ignore - Increment view count
      await supabase.rpc('increment_article_views', { article_id: articleId as string });

      const { data, error } = await supabase
        .from("knowledge_articles")
        .select(`
          *,
          knowledge_categories (*),
          profiles (*)
        `)
        .eq("id", articleId as string)
        .single();

      if (error) throw error;
      return data;
    },
  });

  const { data: categories } = useQuery({
    queryKey: ["knowledge_categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("knowledge_categories")
        .select("*")
        .order("name", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (article) {
      setEditTitle(article.title);
      setEditContent(article.content);
      setEditCategoryId(article.category_id || "");
      setEditTags(article.tags?.join(", ") || "");
      setEditStatus(article.status || "published");
    }
  }, [article]);

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!articleId) return;
      const { error } = await supabase
        .from("knowledge_articles")
        .update({
          title: editTitle,
          content: editContent,
          category_id: editCategoryId,
          tags: editTags.split(",").map(t => t.trim()).filter(Boolean),
          status: editStatus,
          is_published: editStatus === 'published'
        })
        .eq("id", articleId as string);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["knowledge_article", articleId] });
      setIsEditing(false);
      toast.success("Artigo atualizado!");
    },
    onError: (error) => {
      toast.error("Erro ao atualizar: " + error.message);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!articleId) return;
      const { error } = await supabase
        .from("knowledge_articles")
        .delete()
        .eq("id", articleId as string);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Artigo excluído!");
      navigate("/knowledge");
    }
  });

  const voteMutation = useMutation({
    mutationFn: async (helpful: boolean) => {
      if (!currentUser || !articleId) throw new Error("Usuário não autenticado");

      const { error } = await supabase.from("article_feedback").insert({
        article_id: articleId as string,
        user_id: currentUser.id,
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
      toast.error("Você já enviou feedback para este artigo.");
    }
  });

  if (isLoading) return <div className="p-8 text-center animate-pulse">Carregando artigo...</div>;
  if (!article) return <div className="p-8 text-center">Artigo não encontrado.</div>;

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'published': return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case 'draft': return <Clock className="h-4 w-4 text-amber-500" />;
      case 'archived': return <Archive className="h-4 w-4 text-gray-500" />;
      default: return <AlertCircle className="h-4 w-4 text-blue-500" />;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'published': return 'Publicado';
      case 'draft': return 'Rascunho';
      case 'archived': return 'Arquivado';
      default: return status;
    }
  };

  return (
    <div className="max-w-screen-2xl mx-auto space-y-6 pb-20 px-4 md:px-8 lg:px-12">
      {/* Article Navigation & Actions */}
      <div className="flex items-center justify-between sticky top-0 bg-background/80 backdrop-blur-md z-10 py-4 border-b">
        <Button variant="ghost" size="sm" onClick={() => navigate("/knowledge")} className="hover:bg-primary/10">
          <ArrowLeft className="mr-2 h-4 w-4" /> Voltar para a Base
        </Button>
        <div className="flex gap-2">
          {isAdmin && !isEditing && (
            <Button variant="outline" size="sm" onClick={() => setIsEditing(true)} className="gap-2">
              <Pencil className="h-4 w-4" /> Editar
            </Button>
          )}
          {isEditing && (
            <>
              <Button variant="outline" size="sm" onClick={() => setIsEditing(false)} className="gap-2">
                <X className="h-4 w-4" /> Cancelar
              </Button>
              <Button size="sm" onClick={() => updateMutation.mutate()} className="gap-2 bg-green-600 hover:bg-green-700">
                <Save className="h-4 w-4" /> Salvar
              </Button>
            </>
          )}
          {!isEditing && (
            <>
              <Button variant="outline" size="icon" className="h-9 w-9">
                <Share2 className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="icon" onClick={() => window.print()} className="h-9 w-9">
                <Printer className="h-4 w-4" />
              </Button>
            </>
          )}
          {isAdmin && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 text-destructive hover:bg-destructive/10">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Excluir Artigo</AlertDialogTitle>
                  <AlertDialogDescription>
                    Tem certeza que deseja excluir este artigo? Esta ação não pode ser desfeita.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={() => deleteMutation.mutate()} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    Excluir
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>

      {/* Status Bar */}
      <div className="flex items-center gap-4 p-3 bg-muted/40 rounded-lg border">
        <div className="flex items-center gap-2 pr-4 border-r">
          {getStatusIcon(article.status || 'published')}
          <span className="text-sm font-medium">Status: {getStatusLabel(article.status || 'published')}</span>
        </div>
        {isAdmin && isEditing && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Alterar para:</span>
            <Select value={editStatus} onValueChange={setEditStatus}>
              <SelectTrigger className="h-8 w-[140px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="published">Publicado</SelectItem>
                <SelectItem value="draft">Rascunho</SelectItem>
                <SelectItem value="archived">Arquivado</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="flex-1" />
        <div className="text-xs text-muted-foreground flex items-center gap-4">
          <span className="flex items-center gap-1"><Eye className="h-3 w-3" /> {article.views_count} visualizações</span>
          <span className="flex items-center gap-1"><ThumbsUp className="h-3 w-3" /> {article.helpful_count} úteis</span>
        </div>
      </div>

      <article className="space-y-8">
        {isEditing ? (
          <div className="space-y-6 animate-in fade-in duration-500">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Título do Artigo</label>
                <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Categoria</label>
                <Select value={editCategoryId} onValueChange={setEditCategoryId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione uma categoria" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories?.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Tags (separadas por vírgula)</label>
              <Input value={editTags} onChange={(e) => setEditTags(e.target.value)} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Conteúdo</label>
              <ArticleEditor content={editContent} onChange={setEditContent} />
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-4">
              <Badge variant="secondary" className="px-3 py-1 text-sm font-semibold uppercase tracking-wider bg-primary/10 text-primary border-primary/20">
                {article.knowledge_categories?.name}
              </Badge>
              <h1 className="text-4xl font-extrabold tracking-tight lg:text-5xl lg:leading-tight">
                {article.title}
              </h1>
              <div className="flex flex-wrap items-center gap-6 text-sm text-muted-foreground pt-2">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4" /> 
                  <span className="font-medium text-foreground">{article.profiles?.full_name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4" /> 
                  {format(new Date(article.created_at), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                </div>
              </div>
            </div>

            <Card className="shadow-lg border-none bg-card/50 backdrop-blur-sm overflow-hidden min-h-[600px]">
              <CardContent className="p-8 md:p-12 lg:p-16">
                <div 
                  className="prose prose-slate dark:prose-invert max-w-none 
                    prose-headings:font-bold prose-a:text-primary prose-img:rounded-xl prose-img:shadow-md
                    prose-table:border prose-th:bg-muted/50 prose-td:border prose-td:p-2"
                  dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(article.content || "", { USE_PROFILES: { html: true } }) }} 
                />
              </CardContent>
              {article.tags && article.tags.length > 0 && (
                <CardFooter className="flex gap-3 flex-wrap border-t bg-muted/20 p-6">
                  {article.tags.map(tag => (
                    <Badge key={tag} variant="outline" className="bg-background gap-1 py-1">
                      <Tag className="h-3 w-3" /> {tag}
                    </Badge>
                  ))}
                </CardFooter>
              )}
            </Card>

            <section className="bg-gradient-to-br from-primary/10 via-background to-background rounded-2xl p-8 md:p-12 text-center space-y-6 border border-primary/20 shadow-inner">
              <div className="space-y-2">
                <h3 className="font-bold text-2xl">Este artigo foi útil?</h3>
                <p className="text-muted-foreground">Sua avaliação nos ajuda a melhorar nossa documentação.</p>
              </div>
              <div className="flex justify-center gap-6">
                <Button 
                  variant={voted ? "outline" : "default"} 
                  disabled={voted}
                  onClick={() => voteMutation.mutate(true)}
                  className="gap-2 h-12 px-8 text-lg shadow-md transition-all hover:scale-105"
                >
                  <ThumbsUp className="h-5 w-5" /> Sim
                </Button>
                <Button 
                  variant="outline" 
                  disabled={voted}
                  onClick={() => voteMutation.mutate(false)}
                  className="gap-2 h-12 px-8 text-lg transition-all hover:scale-105"
                >
                  <ThumbsDown className="h-5 w-5" /> Não
                </Button>
              </div>
              {voted && <p className="text-sm text-primary font-medium animate-in fade-in slide-in-from-top-2">Obrigado pelo seu feedback! Isso é muito importante para nós.</p>}
            </section>
          </>
        )}
      </article>

      {/* Comments Section */}
      {!isEditing && articleId && <CommentSection articleId={articleId} />}
    </div>
  );
}
