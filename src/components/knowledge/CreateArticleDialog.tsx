import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArticleEditor } from "./ArticleEditor";
import { Plus, Save, X, Pencil } from "lucide-react";
import { toast } from "sonner";
import { useCurrentUser } from "@/hooks/use-current-user";

interface CreateArticleDialogProps {
  categories: any[];
  article?: any;
  mode?: 'create' | 'edit';
}

export function CreateArticleDialog({ categories, article, mode = 'create' }: CreateArticleDialogProps) {
  const { user } = useCurrentUser();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [title, setTitle] = useState(article?.title || "");
  const [categoryId, setCategoryId] = useState(article?.category_id || "");
  const [content, setContent] = useState(article?.content || "");
  const [tags, setTags] = useState(article?.tags?.join(", ") || "");

  const mutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Usuário não autenticado");
      
      const payload = {
        title,
        category_id: categoryId,
        content,
        tags: tags.split(",").map((t: string) => t.trim()).filter(Boolean),
        is_published: true,
        status: 'published'
      };

      if (mode === 'edit' && article?.id) {
        const { error } = await supabase
          .from("knowledge_articles")
          .update(payload)
          .eq("id", article.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("knowledge_articles").insert({
          ...payload,
          author_id: user.id,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["knowledge_articles"] });
      queryClient.invalidateQueries({ queryKey: ["knowledge_article", article?.id] });
      setIsOpen(false);
      if (mode === 'create') resetForm();
      toast.success(mode === 'create' ? "Artigo criado com sucesso!" : "Artigo atualizado!");
    },
    onError: (error) => {
      toast.error("Erro ao salvar artigo: " + error.message);
    }
  });

  const resetForm = () => {
    setTitle("");
    setCategoryId("");
    setContent("");
    setTags("");
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {mode === 'create' ? (
          <Button className="gap-2">
            <Plus className="h-4 w-4" /> Novo Artigo
          </Button>
        ) : (
          <Button variant="ghost" size="icon" className="h-8 w-8 text-primary">
            <Pencil className="h-4 w-4" />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? "Criar Novo Artigo" : "Editar Artigo"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Título</label>
              <Input 
                value={title} 
                onChange={(e) => setTitle(e.target.value)} 
                placeholder="Título do artigo"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Categoria</label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione uma categoria" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Tags (separadas por vírgula)</label>
            <Input 
              value={tags} 
              onChange={(e) => setTags(e.target.value)} 
              placeholder="ti, suporte, tutorial"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Conteúdo</label>
            <ArticleEditor content={content} onChange={setContent} />
          </div>
        </div>

        <DialogFooter className="sticky bottom-0 bg-background pt-2 border-t mt-4">
          <Button variant="outline" onClick={() => setIsOpen(false)} className="gap-2">
            <X className="h-4 w-4" /> Cancelar
          </Button>
          <Button onClick={() => mutation.mutate()} disabled={!title || !categoryId || !content || mutation.isPending} className="gap-2">
            <Save className="h-4 w-4" /> {mode === 'create' ? "Salvar Artigo" : "Atualizar Artigo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
