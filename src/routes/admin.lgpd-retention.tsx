import { useEffect, useState } from "react";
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
import { ShieldAlert, Plus, Pencil, Trash2, Loader2, CalendarClock, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { LgpdSubnav } from "@/components/admin/LgpdSubnav";

interface Policy {
  id: string;
  table_name: string;
  data_type: string;
  retention_days: number;
  legal_basis: string;
  auto_purge_enabled: boolean;
  last_purge_at: string | null;
  notes: string | null;
  is_active: boolean;
  updated_at: string;
}
const EMPTY: Partial<Policy> = {
  table_name: "", data_type: "", retention_days: 365,
  legal_basis: "", auto_purge_enabled: false,
  notes: "", is_active: true,
};

export default function AdminLgpdRetentionPage() {
  const { role, loading: userLoading } = useCurrentUser();
  const isAdmin = role === "administrador";
  const [rows, setRows] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<Policy> | null>(null);
  const [saving, setSaving] = useState(false);
  const [purging, setPurging] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("data_retention_policies" as any).select("*").order("table_name");
    if (error) toast.error("Erro ao carregar políticas");
    else setRows((data as any) ?? []);
    setLoading(false);
  };
  useEffect(() => { if (isAdmin) load(); }, [isAdmin]);

  const validate = (p: Partial<Policy>): string | null => {
    if (!p.table_name?.trim()) return "Nome da tabela é obrigatório";
    if (!p.data_type?.trim()) return "Tipo de dado é obrigatório";
    if (!p.retention_days || p.retention_days <= 0) return "Retenção deve ser maior que zero";
    if (!p.legal_basis?.trim()) return "Base legal é obrigatória";
    return null;
  };

  const save = async () => {
    if (!editing) return;
    const err = validate(editing);
    if (err) { toast.error(err); return; }
    setSaving(true);
    const payload = {
      table_name: editing.table_name,
      data_type: editing.data_type,
      retention_days: editing.retention_days,
      legal_basis: editing.legal_basis,
      auto_purge_enabled: !!editing.auto_purge_enabled,
      notes: editing.notes || null,
      is_active: !!editing.is_active,
    };
    const { error } = editing.id
      ? await supabase.from("data_retention_policies" as any).update(payload).eq("id", editing.id)
      : await supabase.from("data_retention_policies" as any).insert(payload);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Política salva");
    setEditing(null);
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Excluir esta política?")) return;
    const { error } = await supabase.from("data_retention_policies" as any).delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Política excluída");
    load();
  };

  const runPurge = async (p: Policy) => {
    if (!confirm(`Executar expurgo agora conforme a política "${p.table_name} / ${p.data_type}" (${p.retention_days} dias)?\n\nEsta ação é IRREVERSÍVEL.`)) return;
    setPurging(p.id);
    const { data, error } = await supabase.rpc("apply_retention_policy" as any, { _policy_id: p.id });
    setPurging(null);
    if (error) { toast.error(error.message); return; }
    toast.success(`Expurgo concluído. ${(data as any)?.deleted ?? 0} registro(s) removido(s).`);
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
            <CalendarClock className="h-7 w-7 text-primary" /> Políticas de Retenção (LGPD)
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Regras de retenção e expurgo automático de dados antigos.
          </p>
        </div>
        <Button onClick={() => setEditing({ ...EMPTY })}><Plus className="h-4 w-4 mr-2" /> Nova política</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Políticas ({rows.length})</CardTitle>
          <CardDescription>
            Políticas com "Expurgo automático" ativo são aplicadas diariamente pelo job de retenção.
            Você também pode executar manualmente.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : (
            <Table>
              <TableHeader><TableRow>
                <TableHead>Tabela</TableHead><TableHead>Tipo</TableHead>
                <TableHead>Retenção</TableHead><TableHead>Base legal</TableHead>
                <TableHead>Auto</TableHead><TableHead>Último expurgo</TableHead>
                <TableHead>Status</TableHead><TableHead className="text-right">Ações</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {rows.length === 0 && <TableRow><TableCell colSpan={8} className="text-center text-sm text-muted-foreground py-8">Sem políticas.</TableCell></TableRow>}
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs">{r.table_name}</TableCell>
                    <TableCell className="text-xs">{r.data_type}</TableCell>
                    <TableCell className="text-xs">{r.retention_days} dias</TableCell>
                    <TableCell className="text-xs">{r.legal_basis}</TableCell>
                    <TableCell>{r.auto_purge_enabled ? <Badge variant="outline" className="bg-emerald-500/15 text-emerald-600">Sim</Badge> : <Badge variant="outline">Não</Badge>}</TableCell>
                    <TableCell className="text-xs">{r.last_purge_at ? new Date(r.last_purge_at).toLocaleString("pt-BR") : "—"}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={r.is_active ? "bg-emerald-500/15 text-emerald-600" : "bg-slate-500/15 text-slate-600"}>
                        {r.is_active ? "Ativa" : "Inativa"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button variant="ghost" size="sm" onClick={() => runPurge(r)} disabled={purging === r.id || !r.is_active}
                        title="Executar expurgo agora">
                        {purging === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlayCircle className="h-4 w-4 text-primary" />}
                      </Button>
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
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editing?.id ? "Editar política" : "Nova política"}</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tabela *">
                  <Input placeholder="Ex: auth_logs" value={editing.table_name ?? ""}
                    onChange={(e) => setEditing({ ...editing, table_name: e.target.value })} />
                </Field>
                <Field label="Tipo de dado *">
                  <Input placeholder="Ex: log_seguranca" value={editing.data_type ?? ""}
                    onChange={(e) => setEditing({ ...editing, data_type: e.target.value })} />
                </Field>
              </div>
              <Field label="Retenção (dias) *">
                <Input type="number" min={1} value={editing.retention_days ?? 0}
                  onChange={(e) => setEditing({ ...editing, retention_days: Number(e.target.value) })} />
              </Field>
              <Field label="Base legal *">
                <Input value={editing.legal_basis ?? ""} onChange={(e) => setEditing({ ...editing, legal_basis: e.target.value })} />
              </Field>
              <Field label="Observações">
                <Textarea rows={3} value={editing.notes ?? ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
              </Field>
              <div className="flex items-center justify-between gap-4 pt-2 border-t">
                <div className="flex items-center gap-2">
                  <Switch checked={!!editing.auto_purge_enabled}
                    onCheckedChange={(v) => setEditing({ ...editing, auto_purge_enabled: v })} />
                  <Label>Expurgo automático</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={!!editing.is_active}
                    onCheckedChange={(v) => setEditing({ ...editing, is_active: v })} />
                  <Label>Ativa</Label>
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
