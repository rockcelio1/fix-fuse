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
import { Plus, Save, X } from "lucide-react";
import { toast } from "sonner";
import { useCurrentUser } from "@/hooks/use-current-user";

interface CreateArticleDialogProps {
  categories: any[];
}

export function CreateArticleDialog({ categories }: CreateArticleDialogProps) {
  const { user } = useCurrentUser();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState("");

  const mutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Usuário não autenticado");
      
      const { error } = await supabase.from("knowledge_articles").insert({
        title,
        category_id: categoryId,
        content,
        author_id: user.id,
        tags: tags.split(",").map(t => t.trim()).filter(Boolean),
        is_published: true,
        status: 'published'
      });

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["knowledge_articles"] });
      setIsOpen(false);
      resetForm();
      toast.success("Artigo criado com sucesso!");
    },
    onError: (error) => {
      toast.error("Erro ao criar artigo: " + error.message);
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
        <Button className="gap-2">
          <Plus className="h-4 w-4" /> Novo Artigo
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Criar Novo Artigo</DialogTitle>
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
            <Save className="h-4 w-4" /> Salvar Artigo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
