import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { MessageSquare, Send, ThumbsUp, Trash2, Lightbulb } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useCurrentUser } from "@/hooks/use-current-user";

interface CommentSectionProps {
  articleId: string;
}

export function CommentSection({ articleId }: CommentSectionProps) {
  const { user } = useCurrentUser();
  const queryClient = useQueryClient();
  const [newComment, setNewComment] = useState("");
  const [isSuggestion, setIsSuggestion] = useState(false);

  const { data: comments, isLoading } = useQuery({
    queryKey: ["knowledge_comments", articleId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("knowledge_comments")
        .select(`
          *,
          profiles (full_name, avatar_url)
        `)
        .eq("article_id", articleId)
        .order("created_at", { ascending: true });

      if (error) throw error;
      return data;
    },
  });

  const commentMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Usuário não autenticado");
      if (!newComment.trim()) return;

      const { error } = await supabase.from("knowledge_comments").insert({
        article_id: articleId,
        user_id: user.id,
        content: newComment,
        is_suggestion: isSuggestion
      });

      if (error) throw error;
    },
    onSuccess: () => {
      setNewComment("");
      setIsSuggestion(false);
      queryClient.invalidateQueries({ queryKey: ["knowledge_comments", articleId] });
      toast.success("Comentário enviado!");
    },
    onError: (error) => {
      toast.error("Erro ao enviar comentário: " + error.message);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("knowledge_comments").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["knowledge_comments", articleId] });
      toast.success("Comentário excluído");
    }
  });

  if (isLoading) return <div className="py-4 text-center">Carregando comentários...</div>;

  return (
    <div className="space-y-6 pt-8 border-t">
      <div className="flex items-center gap-2">
        <MessageSquare className="h-5 w-5 text-primary" />
        <h3 className="text-xl font-semibold">Comentários e Sugestões</h3>
        <Badge variant="secondary">{comments?.length || 0}</Badge>
      </div>

      <div className="space-y-4">
        {comments?.map((comment) => (
          <div key={comment.id} className={`flex gap-4 p-4 rounded-lg border bg-card transition-all hover:shadow-sm ${comment.is_suggestion ? 'border-amber-200 bg-amber-50/30 dark:border-amber-900/30 dark:bg-amber-900/10' : ''}`}>
            <Avatar className="h-10 w-10 border">
              <AvatarImage src={comment.profiles?.avatar_url || ""} />
              <AvatarFallback>{comment.profiles?.full_name?.charAt(0) || "U"}</AvatarFallback>
            </Avatar>
            <div className="flex-1 space-y-1">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{comment.profiles?.full_name}</span>
                  {comment.is_suggestion && (
                    <Badge variant="outline" className="text-[10px] bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-800 flex items-center gap-1">
                      <Lightbulb className="h-3 w-3" /> Sugestão
                    </Badge>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(comment.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                  </span>
                </div>
                {user?.id === comment.user_id && (
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => deleteMutation.mutate(comment.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <p className="text-sm whitespace-pre-wrap">{comment.content}</p>
            </div>
          </div>
        ))}

        {comments?.length === 0 && (
          <p className="text-center text-muted-foreground py-8 border rounded-lg border-dashed">
            Nenhum comentário ainda. Seja o primeiro a comentar!
          </p>
        )}
      </div>

      <div className="space-y-4 bg-muted/30 p-4 rounded-xl border">
        <div className="flex items-center justify-between mb-2">
          <label className="text-sm font-medium">Deixe seu comentário ou sugestão</label>
          <div className="flex items-center gap-2">
            <Button 
              variant={isSuggestion ? "default" : "outline"} 
              size="sm" 
              className={`text-xs gap-1 h-7 ${isSuggestion ? 'bg-amber-600 hover:bg-amber-700' : ''}`}
              onClick={() => setIsSuggestion(!isSuggestion)}
            >
              <Lightbulb className={`h-3 w-3 ${isSuggestion ? 'fill-current' : ''}`} />
              {isSuggestion ? "É uma sugestão" : "Marcar como sugestão"}
            </Button>
          </div>
        </div>
        <Textarea
          placeholder={isSuggestion ? "Descreva sua sugestão para melhorar este artigo..." : "O que você achou deste artigo?"}
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
          className="min-h-[100px] bg-background"
        />
        <div className="flex justify-end">
          <Button 
            onClick={() => commentMutation.mutate()} 
            disabled={!newComment.trim() || commentMutation.isPending}
            className="gap-2"
          >
            <Send className="h-4 w-4" /> Enviar
          </Button>
        </div>
      </div>
    </div>
  );
}
