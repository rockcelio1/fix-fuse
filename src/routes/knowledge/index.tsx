import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { 
  Search, 
  BookOpen, 
  HelpCircle, 
  Eye, 
  ThumbsUp, 
  ChevronRight,
  Clock,
  User,
  Tag,
  Settings,
  Plus
} from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { CategorySuggestionDialog } from "@/components/knowledge/CategorySuggestionDialog";
import { CategoryManager } from "@/components/knowledge/CategoryManager";
import { CreateArticleDialog } from "@/components/knowledge/CreateArticleDialog";
import { useCurrentUser } from "@/hooks/use-current-user";

export const Route = createFileRoute("/knowledge/")({
  component: KnowledgeBasePage,
});

function KnowledgeBasePage() {
  const navigate = useNavigate();
  const { role } = useCurrentUser();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const isAdmin = role === "administrador" || role === "coordenador";

  const { data: articles, isLoading } = useQuery({
    queryKey: ["knowledge_articles"],
    queryFn: async () => {
      let query = supabase
        .from("knowledge_articles")
        .select(`
          *,
          knowledge_categories (name),
          profiles (full_name)
        `);
      
      if (!isAdmin) {
        query = query.eq("is_published", true);
      }
      
      const { data, error } = await query.order("created_at", { ascending: false });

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

  const filteredArticles = articles?.filter((article) => {
    const matchesSearch = 
      article.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      article.content.toLowerCase().includes(searchTerm.toLowerCase()) ||
      article.tags?.some(tag => tag.toLowerCase().includes(searchTerm.toLowerCase()));
    
    const matchesCategory = !selectedCategoryId || article.category_id === selectedCategoryId;
    
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-8">
      <div className="text-center max-w-2xl mx-auto space-y-4">
        <h1 className="text-3xl font-bold tracking-tight">Base de Conhecimento</h1>
        <p className="text-muted-foreground text-lg">
          Encontre soluções rápidas e guias para os problemas mais comuns.
        </p>
        <div className="relative">
          <Search className="absolute left-4 top-3.5 h-5 w-5 text-muted-foreground" />
          <Input
            placeholder="O que você está procurando hoje?"
            className="pl-12 h-12 text-lg shadow-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-4">
        <aside className="lg:col-span-1 space-y-6">
          <div>
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <HelpCircle className="h-4 w-4" /> Categorias
            </h3>
            <div className="space-y-1">
              <Button 
                variant={!selectedCategoryId ? "secondary" : "ghost"} 
                className="w-full justify-start font-normal"
                onClick={() => setSelectedCategoryId(null)}
              >
                Todas as categorias
              </Button>
              {categories?.map((cat) => (
                <Button 
                  key={cat.id} 
                  variant={selectedCategoryId === cat.id ? "secondary" : "ghost"} 
                  className={`w-full justify-start font-normal transition-all duration-300 ${
                    selectedCategoryId === cat.id 
                      ? "bg-primary/10 text-primary font-bold shadow-inner ring-1 ring-primary/20" 
                      : "text-muted-foreground hover:text-foreground hover:bg-primary/5"
                  }`}
                  onClick={() => setSelectedCategoryId(cat.id)}
                >
                  {cat.name}
                </Button>
              ))}
              
              <div className="pt-4 border-t mt-4 space-y-2">
                {isAdmin && <CategoryManager />}
                <CategorySuggestionDialog categories={categories || []} />
              </div>
            </div>
          </div>
        </aside>

        <div className="lg:col-span-3 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <h3 className="text-lg font-semibold">Artigos</h3>
              <div className="flex gap-2">
                <Badge variant="outline" className="cursor-pointer">Mais Visualizados</Badge>
                <Badge variant="outline" className="cursor-pointer">Mais Úteis</Badge>
              </div>
            </div>
            {isAdmin && <CreateArticleDialog categories={categories || []} />}
          </div>

          {isLoading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[1, 2, 3, 4].map((i) => (
                <Card key={i} className="animate-pulse h-48" />
              ))}
            </div>
          ) : filteredArticles?.length === 0 ? (
            <Card className="p-12 text-center">
              <BookOpen className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
              <h3 className="text-lg font-medium">Nenhum artigo encontrado</h3>
              <p className="text-muted-foreground mt-2">
                Tente buscar por termos diferentes ou navegue pelas categorias.
              </p>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredArticles?.map((article) => (
                <Card key={article.id} className="hover:border-primary/50 transition-colors cursor-pointer group relative" onClick={() => navigate({ to: "/knowledge/$articleId", params: { articleId: article.id } })}>
                  {isAdmin && (
                    <div className="absolute top-2 right-2 z-10" onClick={(e) => e.stopPropagation()}>
                      <CreateArticleDialog categories={categories || []} article={article} mode="edit" />
                    </div>
                  )}
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between mb-2">
                      <Badge variant="secondary" className="text-[10px] uppercase font-bold tracking-wider">
                        {article.knowledge_categories?.name}
                      </Badge>
                      {isAdmin && (
                        <Badge variant={article.is_published ? "default" : "outline"} className="text-[10px]">
                          {article.is_published ? 'Publicado' : 'Rascunho'}
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="text-lg group-hover:text-primary transition-colors">
                      {article.title}
                    </CardTitle>
                    <CardDescription className="line-clamp-2">
                      {article.content.replace(/<[^>]*>/g, '')}
                    </CardDescription>
                  </CardHeader>
                  <CardFooter className="pt-2 flex justify-between text-xs text-muted-foreground border-t bg-muted/30">
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1">
                        <Eye className="h-3 w-3" /> {article.views_count}
                      </span>
                      <span className="flex items-center gap-1">
                        <ThumbsUp className="h-3 w-3" /> {article.helpful_count}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <ChevronRight className="h-3 w-3" />
                    </div>
                  </CardFooter>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
