import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Navigate, Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, ShieldAlert, Search, RefreshCw, ExternalLink } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { SettingsAdminSubnav } from "@/components/admin/SettingsAdminSubnav";

type AuditRow = {
  id: string;
  user_id: string | null;
  ticket_id: string | null;
  comment_id: string | null;
  source: string | null;
  user_agent: string | null;
  created_at: string;
  user?: { full_name: string | null; email: string | null } | null;
  ticket?: { ticket_number: string | null; title: string | null } | null;
};

const PAGE_SIZE = 50;

/**
 * Auditoria de aberturas de chamado via deep link do e-mail.
 * Restrito a administradores/coordenadores. Usa filtros server-side
 * para não trafegar dados desnecessários.
 */
export default function AdminDeeplinkAuditPage() {
  const { user, role, loading: authLoading } = useCurrentUser();
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(0);

  const [fUser, setFUser] = useState("");
  const [fTicket, setFTicket] = useState("");
  const [fComment, setFComment] = useState("");
  const [fFrom, setFFrom] = useState("");
  const [fTo, setFTo] = useState("");

  const allowed = useMemo(
    () => role === "administrador" || role === "coordenador",
    [role],
  );

  const load = async (targetPage = 0) => {
    if (!allowed) return;
    setLoading(true);
    try {
      let q = supabase
        .from("ticket_deeplink_audit")
        .select("id, user_id, ticket_id, comment_id, source, user_agent, created_at", { count: "exact" })
        .order("created_at", { ascending: false });

      if (fUser.trim()) q = q.eq("user_id", fUser.trim());
      if (fTicket.trim()) q = q.eq("ticket_id", fTicket.trim());
      if (fComment.trim()) q = q.eq("comment_id", fComment.trim());
      if (fFrom) q = q.gte("created_at", new Date(fFrom).toISOString());
      if (fTo) {
        const to = new Date(fTo);
        to.setHours(23, 59, 59, 999);
        q = q.lte("created_at", to.toISOString());
      }

      const from = targetPage * PAGE_SIZE;
      q = q.range(from, from + PAGE_SIZE - 1);

      const { data, error, count } = await q;
      if (error) throw error;
      const base = (data as any[]) || [];

      // Hidrata usuário e chamado em lote (FK aponta para auth.users, então
      // precisamos buscar em profiles/tickets separadamente).
      const userIds = Array.from(new Set(base.map((r) => r.user_id).filter(Boolean)));
      const ticketIds = Array.from(new Set(base.map((r) => r.ticket_id).filter(Boolean)));

      const [profilesRes, ticketsRes] = await Promise.all([
        userIds.length
          ? supabase.from("profiles").select("id, full_name, email").in("id", userIds)
          : Promise.resolve({ data: [] as any[] }),
        ticketIds.length
          ? supabase.from("tickets").select("id, ticket_number, title").in("id", ticketIds)
          : Promise.resolve({ data: [] as any[] }),
      ]);

      const usersById = new Map((profilesRes.data || []).map((p: any) => [p.id, p]));
      const ticketsById = new Map((ticketsRes.data || []).map((t: any) => [t.id, t]));

      const hydrated: AuditRow[] = base.map((r) => ({
        ...r,
        user: usersById.get(r.user_id) || null,
        ticket: ticketsById.get(r.ticket_id) || null,
      }));

      setRows(hydrated);
      setTotal(count ?? 0);
      setPage(targetPage);
    } catch (err) {
      console.error("[deeplink-audit] load failed", err);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (allowed) load(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed]);

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  if (!allowed) {
    return (
      <div className="container mx-auto p-6 max-w-3xl">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-destructive" />
              Acesso restrito
            </CardTitle>
            <CardDescription>
              Esta tela é exclusiva para administradores e coordenadores.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="container mx-auto p-6 space-y-4">
      <SettingsAdminSubnav />
      <Card>
        <CardHeader>
          <CardTitle>Auditoria de Deep Links de E-mail</CardTitle>
          <CardDescription>
            Registros de aberturas de chamados via link enviado por e-mail. Use os filtros abaixo para investigar acessos.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <div className="space-y-1">
              <Label htmlFor="fUser" className="text-xs">Usuário (UUID)</Label>
              <Input id="fUser" value={fUser} onChange={(e) => setFUser(e.target.value)} placeholder="user_id" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fTicket" className="text-xs">Chamado (UUID)</Label>
              <Input id="fTicket" value={fTicket} onChange={(e) => setFTicket(e.target.value)} placeholder="ticket_id" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fComment" className="text-xs">Comentário (UUID)</Label>
              <Input id="fComment" value={fComment} onChange={(e) => setFComment(e.target.value)} placeholder="comment_id" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fFrom" className="text-xs">De</Label>
              <Input id="fFrom" type="date" value={fFrom} onChange={(e) => setFFrom(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fTo" className="text-xs">Até</Label>
              <Input id="fTo" type="date" value={fTo} onChange={(e) => setFTo(e.target.value)} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => load(0)} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Search className="h-4 w-4 mr-2" />}
              Filtrar
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setFUser(""); setFTicket(""); setFComment(""); setFFrom(""); setFTo("");
                setTimeout(() => load(0), 0);
              }}
              disabled={loading}
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Limpar
            </Button>
            <span className="text-xs text-muted-foreground ml-auto">
              {total} registro(s)
            </span>
          </div>

          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Quando</TableHead>
                  <TableHead>Usuário</TableHead>
                  <TableHead>Chamado</TableHead>
                  <TableHead>Comentário</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 && !loading && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-6">
                      Nenhum registro encontrado.
                    </TableCell>
                  </TableRow>
                )}
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-xs">
                      {format(new Date(r.created_at), "dd/MM/yy HH:mm:ss", { locale: ptBR })}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium">{r.user?.full_name || "—"}</div>
                      <div className="text-muted-foreground">{r.user?.email || r.user_id}</div>
                    </TableCell>
                    <TableCell className="text-xs">
                      {r.ticket?.ticket_number ? (
                        <div className="font-medium">#{r.ticket.ticket_number}</div>
                      ) : null}
                      <div className="text-muted-foreground truncate max-w-[220px]" title={r.ticket?.title || ""}>
                        {r.ticket?.title || r.ticket_id}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs font-mono max-w-[160px] truncate" title={r.comment_id || ""}>
                      {r.comment_id ? r.comment_id.slice(0, 8) + "…" : "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="text-[10px] uppercase">
                        {r.source || "—"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {r.ticket_id && (
                        <Button asChild variant="ghost" size="sm">
                          <Link
                            to={`/chamados/${r.ticket_id}${r.comment_id ? `?tab=comments&comment=${r.comment_id}#comment-${r.comment_id}` : ""}`}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              Página {page + 1} de {totalPages}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => load(page - 1)} disabled={page === 0 || loading}>
                Anterior
              </Button>
              <Button size="sm" variant="outline" onClick={() => load(page + 1)} disabled={page + 1 >= totalPages || loading}>
                Próxima
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
