import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, Pencil, Power } from "lucide-react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Navigate } from "react-router-dom";

interface Category {
  id: string;
  name: string;
  active: boolean | null;
}

interface Subcategory {
  id: string;
  category_id: string;
  name: string;
  active: boolean | null;
  priority_default: string | null;
  sla_default_hours: number | null;
}

type EditorState = {
  id?: string;
  name: string;
  priority_default: string;
  sla_default_hours: string;
};

const EMPTY_EDITOR: EditorState = {
  name: "",
  priority_default: "",
  sla_default_hours: "",
};

export default function SubcategoriasAdminPage() {
  const { role, isLoading: userLoading } = useCurrentUser();
  const qc = useQueryClient();
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editor, setEditor] = useState<EditorState>(EMPTY_EDITOR);

  const { data: categories } = useQuery({
    queryKey: ["admin-categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ticket_categories")
        .select("id, name, active")
        .order("name");
      if (error) throw error;
      return (data ?? []) as Category[];
    },
    staleTime: 60_000,
  });

  const { data: subcategories, isLoading: subsLoading } = useQuery({
    queryKey: ["admin-subcategories", selectedCategory],
    enabled: !!selectedCategory,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ticket_subcategories")
        .select("id, category_id, name, active, priority_default, sla_default_hours")
        .eq("category_id", selectedCategory)
        .order("name");
      if (error) throw error;
      return (data ?? []) as Subcategory[];
    },
    staleTime: 30_000,
  });

  const upsertMutation = useMutation({
    mutationFn: async (payload: EditorState) => {
      if (!selectedCategory) throw new Error("Selecione uma categoria");
      const name = payload.name.trim();
      if (name.length < 3) throw new Error("Nome deve ter pelo menos 3 caracteres.");

      const row = {
        category_id: selectedCategory,
        name,
        priority_default: payload.priority_default || null,
        sla_default_hours: payload.sla_default_hours
          ? Number(payload.sla_default_hours)
          : null,
      };

      if (payload.id) {
        const { error } = await supabase
          .from("ticket_subcategories")
          .update(row)
          .eq("id", payload.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("ticket_subcategories").insert(row);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Subcategoria salva com sucesso.");
      qc.invalidateQueries({ queryKey: ["admin-subcategories", selectedCategory] });
      setEditorOpen(false);
      setEditor(EMPTY_EDITOR);
    },
    onError: (err: any) => {
      const msg = err?.message || "Erro ao salvar subcategoria.";
      if (msg.includes("duplicate") || msg.includes("ticket_subcategories_cat_name_ci_uidx")) {
        toast.error("Já existe uma subcategoria com esse nome nesta categoria.");
      } else {
        toast.error(msg);
      }
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async (sub: Subcategory) => {
      const { error } = await supabase
        .from("ticket_subcategories")
        .update({ active: !(sub.active ?? true) })
        .eq("id", sub.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-subcategories", selectedCategory] });
    },
    onError: (err: any) => toast.error(err?.message || "Erro ao alterar status."),
  });

  const selectedCategoryName = useMemo(
    () => categories?.find((c) => c.id === selectedCategory)?.name ?? "",
    [categories, selectedCategory]
  );

  if (userLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (role !== "administrador") {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="container mx-auto py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Subcategorias</h1>
        <p className="text-muted-foreground">
          Crie, edite e ative/desative subcategorias por categoria de chamado.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Categoria</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row items-start sm:items-end gap-4">
            <div className="flex-1 w-full sm:max-w-md">
              <Label className="text-xs uppercase opacity-70">Selecione a categoria</Label>
              <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                <SelectTrigger>
                  <SelectValue placeholder="Escolha uma categoria" />
                </SelectTrigger>
                <SelectContent>
                  {(categories ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              disabled={!selectedCategory}
              onClick={() => {
                setEditor(EMPTY_EDITOR);
                setEditorOpen(true);
              }}
            >
              <Plus className="h-4 w-4 mr-2" />
              Nova subcategoria
            </Button>
          </div>
        </CardContent>
      </Card>

      {selectedCategory && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Subcategorias de “{selectedCategoryName}”
            </CardTitle>
          </CardHeader>
          <CardContent>
            {subsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : !subcategories?.length ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                Nenhuma subcategoria cadastrada nesta categoria.
              </p>
            ) : (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead className="w-[140px]">Prioridade padrão</TableHead>
                      <TableHead className="w-[120px]">SLA (h)</TableHead>
                      <TableHead className="w-[120px]">Status</TableHead>
                      <TableHead className="w-[160px] text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {subcategories.map((sub) => {
                      const isActive = sub.active ?? true;
                      return (
                        <TableRow key={sub.id}>
                          <TableCell className="font-medium">{sub.name}</TableCell>
                          <TableCell>{sub.priority_default ?? "—"}</TableCell>
                          <TableCell>{sub.sla_default_hours ?? "—"}</TableCell>
                          <TableCell>
                            <Badge variant={isActive ? "default" : "secondary"}>
                              {isActive ? "Ativa" : "Inativa"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setEditor({
                                    id: sub.id,
                                    name: sub.name,
                                    priority_default: sub.priority_default ?? "",
                                    sla_default_hours:
                                      sub.sla_default_hours != null
                                        ? String(sub.sla_default_hours)
                                        : "",
                                  });
                                  setEditorOpen(true);
                                }}
                              >
                                <Pencil className="h-4 w-4 mr-1" />
                                Editar
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => toggleActiveMutation.mutate(sub)}
                              >
                                <Power className="h-4 w-4 mr-1" />
                                {isActive ? "Desativar" : "Ativar"}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editor.id ? "Editar subcategoria" : "Nova subcategoria"}
            </DialogTitle>
            <DialogDescription>
              Categoria: <strong>{selectedCategoryName}</strong>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sub-name">Nome *</Label>
              <Input
                id="sub-name"
                value={editor.name}
                onChange={(e) => setEditor((s) => ({ ...s, name: e.target.value }))}
                placeholder="Ex: Treinamento Inicial de Informática"
                maxLength={120}
              />
              <p className="text-xs text-muted-foreground">
                Nomes são normalizados automaticamente (acentos, capitalização e correções comuns).
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sub-prio">Prioridade padrão</Label>
                <Select
                  value={editor.priority_default || "none"}
                  onValueChange={(v) =>
                    setEditor((s) => ({ ...s, priority_default: v === "none" ? "" : v }))
                  }
                >
                  <SelectTrigger id="sub-prio">
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sem padrão</SelectItem>
                    <SelectItem value="baixa">Baixa</SelectItem>
                    <SelectItem value="media">Média</SelectItem>
                    <SelectItem value="alta">Alta</SelectItem>
                    <SelectItem value="critica">Crítica</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sub-sla">SLA (horas)</Label>
                <Input
                  id="sub-sla"
                  type="number"
                  min={0}
                  value={editor.sla_default_hours}
                  onChange={(e) =>
                    setEditor((s) => ({ ...s, sla_default_hours: e.target.value }))
                  }
                  placeholder="Ex: 24"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditorOpen(false)}
              disabled={upsertMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              onClick={() => upsertMutation.mutate(editor)}
              disabled={upsertMutation.isPending}
            >
              {upsertMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
