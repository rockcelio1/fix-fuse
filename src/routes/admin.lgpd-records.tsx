import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShieldAlert, Plus, Pencil, Trash2, Loader2, FileText, Search, X } from "lucide-react";
import { toast } from "sonner";
import { LgpdSubnav } from "@/components/admin/LgpdSubnav";


interface Record {
  id: string;
  purpose: string;
  legal_basis: string;
  data_categories: string[];
  data_subjects: string[];
  shared_with: string | null;
  international_transfer: boolean;
  retention_period: string;
  security_measures: string | null;
  controller: string;
  dpo_contact: string | null;
  notes: string | null;
  is_active: boolean;
  updated_at: string;
}

const EMPTY: Partial<Record> = {
  purpose: "",
  legal_basis: "consentimento",
  data_categories: [],
  data_subjects: [],
  shared_with: "",
  international_transfer: false,
  retention_period: "",
  security_measures: "",
  controller: "FACOM/UFU",
  dpo_contact: "",
  notes: "",
  is_active: true,
};

const LEGAL_BASES = [
  "consentimento", "cumprimento_obrigacao_legal", "execucao_contrato",
  "interesse_legitimo", "protecao_credito", "exercicio_direitos",
  "protecao_vida", "tutela_saude", "politicas_publicas",
];

export default function AdminLgpdRecordsPage() {
  const { role, loading: userLoading } = useCurrentUser();
  const isAdmin = role === "administrador";
  const [rows, setRows] = useState<Record[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<Record> | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [filterBase, setFilterBase] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filterBase !== "all" && r.legal_basis !== filterBase) return false;
      if (filterStatus === "active" && !r.is_active) return false;
      if (filterStatus === "inactive" && r.is_active) return false;
      if (!q) return true;
      const hay = [
        r.purpose, r.legal_basis, r.controller ?? "", r.retention_period,
        (r.data_categories ?? []).join(" "), (r.data_subjects ?? []).join(" "),
        r.shared_with ?? "", r.notes ?? "",
      ].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }, [rows, search, filterBase, filterStatus]);


  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("data_processing_records" as any).select("*").order("purpose");
    if (error) toast.error("Erro ao carregar registros");
    else setRows((data as any) ?? []);
    setLoading(false);
  };
  useEffect(() => { if (isAdmin) load(); }, [isAdmin]);

  const validate = (r: Partial<Record>): string | null => {
    if (!r.purpose?.trim()) return "Finalidade é obrigatória";
    if (!r.legal_basis?.trim()) return "Base legal é obrigatória";
    if (!r.retention_period?.trim()) return "Período de retenção é obrigatório";
    if (!r.controller?.trim()) return "Controlador é obrigatório";
    if (!r.data_categories || r.data_categories.length === 0) return "Informe ao menos uma categoria de dado";
    if (!r.data_subjects || r.data_subjects.length === 0) return "Informe ao menos um titular de dado";
    return null;
  };

  const save = async () => {
    if (!editing) return;
    const err = validate(editing);
    if (err) { toast.error(err); return; }
    setSaving(true);
    const payload = {
      purpose: editing.purpose,
      legal_basis: editing.legal_basis,
      data_categories: editing.data_categories,
      data_subjects: editing.data_subjects,
      shared_with: editing.shared_with || null,
      international_transfer: !!editing.international_transfer,
      retention_period: editing.retention_period,
      security_measures: editing.security_measures || null,
      controller: editing.controller,
      dpo_contact: editing.dpo_contact || null,
      notes: editing.notes || null,
      is_active: !!editing.is_active,
    };
    const { error } = editing.id
      ? await supabase.from("data_processing_records" as any).update(payload).eq("id", editing.id)
      : await supabase.from("data_processing_records" as any).insert(payload);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Registro salvo");
    setEditing(null);
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Excluir este registro? Esta ação é irreversível.")) return;
    const { error } = await supabase.from("data_processing_records" as any).delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Registro excluído");
    load();
  };

  if (userLoading) return <div className="flex items-center justify-center p-12"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (!isAdmin) return (
    <div className="p-8"><Card><CardHeader>
      <CardTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5" /> Acesso restrito</CardTitle>
      <CardDescription>Área exclusiva para administradores.</CardDescription>
    </CardHeader></Card></div>
  );

  return (
    <div className="p-4 md:p-8 space-y-6">
      <LgpdSubnav />
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
            <FileText className="h-7 w-7 text-primary" /> Registros de Tratamento (LGPD Art. 37)
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Registro das operações de tratamento de dados pessoais realizadas pelo sistema.
          </p>
        </div>
        <Button onClick={() => setEditing({ ...EMPTY })}>
          <Plus className="h-4 w-4 mr-2" /> Novo registro
        </Button>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <CardTitle>Registros ({filtered.length} de {rows.length})</CardTitle>
            {(search || filterBase !== "all" || filterStatus !== "all") && (
              <Button variant="ghost" size="sm" onClick={() => { setSearch(""); setFilterBase("all"); setFilterStatus("all"); }}>
                <X className="h-4 w-4 mr-1" /> Limpar filtros
              </Button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por finalidade, categoria, titular…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={filterBase} onValueChange={setFilterBase}>
              <SelectTrigger><SelectValue placeholder="Base legal" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as bases legais</SelectItem>
                {LEGAL_BASES.map((b) => <SelectItem key={b} value={b}>{b.replace(/_/g, " ")}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os status</SelectItem>
                <SelectItem value="active">Ativos</SelectItem>
                <SelectItem value="inactive">Inativos</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : (
            <Table>
              <TableHeader><TableRow>
                <TableHead>Finalidade</TableHead><TableHead>Base legal</TableHead>
                <TableHead>Titulares</TableHead><TableHead>Retenção</TableHead>
                <TableHead>Status</TableHead><TableHead className="text-right">Ações</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {filtered.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-8">{rows.length === 0 ? 'Sem registros. Clique em "Novo registro" para começar.' : "Nenhum registro corresponde aos filtros aplicados."}</TableCell></TableRow>}

                {filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.purpose}</TableCell>
                    <TableCell className="text-xs">{r.legal_basis}</TableCell>
                    <TableCell className="text-xs">{r.data_subjects.join(", ")}</TableCell>
                    <TableCell className="text-xs">{r.retention_period}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={r.is_active ? "bg-emerald-500/15 text-emerald-600" : "bg-slate-500/15 text-slate-600"}>
                        {r.is_active ? "Ativo" : "Inativo"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="sm" onClick={() => remove(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing?.id ? "Editar registro" : "Novo registro"}</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-4">
              <Field label="Finalidade *">
                <Textarea rows={2} value={editing.purpose ?? ""} onChange={(e) => setEditing({ ...editing, purpose: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Base legal *">
                  <select className="w-full border rounded-md px-3 py-2 bg-background text-sm"
                    value={editing.legal_basis ?? ""}
                    onChange={(e) => setEditing({ ...editing, legal_basis: e.target.value })}>
                    {LEGAL_BASES.map((b) => <option key={b} value={b}>{b.replace(/_/g, " ")}</option>)}
                  </select>
                </Field>
                <Field label="Controlador *">
                  <Input value={editing.controller ?? ""} onChange={(e) => setEditing({ ...editing, controller: e.target.value })} />
                </Field>
              </div>
              <Field label="Categorias de dados * (separe por vírgula)">
                <Input value={(editing.data_categories ?? []).join(", ")}
                  onChange={(e) => setEditing({ ...editing, data_categories: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} />
              </Field>
              <Field label="Titulares dos dados * (separe por vírgula)">
                <Input value={(editing.data_subjects ?? []).join(", ")}
                  onChange={(e) => setEditing({ ...editing, data_subjects: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} />
              </Field>
              <Field label="Compartilhado com">
                <Input value={editing.shared_with ?? ""} onChange={(e) => setEditing({ ...editing, shared_with: e.target.value })} />
              </Field>
              <Field label="Período de retenção *">
                <Input placeholder="Ex: 5 anos após encerramento do vínculo"
                  value={editing.retention_period ?? ""} onChange={(e) => setEditing({ ...editing, retention_period: e.target.value })} />
              </Field>
              <Field label="Medidas de segurança">
                <Textarea rows={2} value={editing.security_measures ?? ""} onChange={(e) => setEditing({ ...editing, security_measures: e.target.value })} />
              </Field>
              <Field label="Contato do DPO">
                <Input value={editing.dpo_contact ?? ""} onChange={(e) => setEditing({ ...editing, dpo_contact: e.target.value })} />
              </Field>
              <Field label="Observações">
                <Textarea rows={2} value={editing.notes ?? ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
              </Field>
              <div className="flex items-center justify-between gap-4 pt-2 border-t">
                <div className="flex items-center gap-2">
                  <Switch checked={!!editing.international_transfer}
                    onCheckedChange={(v) => setEditing({ ...editing, international_transfer: v })} />
                  <Label>Transferência internacional</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={!!editing.is_active}
                    onCheckedChange={(v) => setEditing({ ...editing, is_active: v })} />
                  <Label>Ativo</Label>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label className="text-xs font-medium">{label}</Label>{children}</div>;
}
