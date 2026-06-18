import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ShieldAlert, Search, Filter, AlertTriangle } from "lucide-react";

export default function ProfileAuditPage() {
  const queryClient = useQueryClient();
  const [userFilter, setUserFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data: logs, isLoading } = useQuery({
    queryKey: ["profile_save_logs_advanced", userFilter, statusFilter],
    queryFn: async () => {
      let query = supabase
        .from("profile_save_logs")
        .select(`
          id,
          user_id,
          error_message,
          payload,
          context,
          created_at
        `)
        .order("created_at", { ascending: false });

      if (statusFilter === "rls") {
        query = query.or('error_message.ilike.%42501%,error_message.ilike.%permissão%');
      } else if (statusFilter === "validation") {
        query = query.ilike('error_message', '%validação%');
      }

      const { data, error } = await query.limit(100);
      if (error) throw error;

      // Busca perfis manualmente para evitar erro de relação no JS/TS
      const userIds = [...new Set(data.map(d => d.user_id))].filter(Boolean);
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, email, full_name")
        .in("id", userIds as string[]);

      const dataWithProfiles = data.map(log => ({
        ...log,
        profiles: profiles?.find(p => p.id === log.user_id)
      }));

      if (userFilter) {
        return dataWithProfiles.filter(log => 
          log.profiles?.full_name?.toLowerCase().includes(userFilter.toLowerCase()) ||
          log.profiles?.email?.toLowerCase().includes(userFilter.toLowerCase())
        );
      }
      return dataWithProfiles;
    },
  });

  const { data: alerts } = useQuery({
    queryKey: ["security_alerts_active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("security_alerts")
        .select(`*`)
        .eq("resolved", false)
        .order("created_at", { ascending: false });
      if (error) throw error;

      const userIds = [...new Set(data.map(d => d.user_id))].filter(Boolean);
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", userIds as string[]);

      return data.map(alert => ({
        ...alert,
        profiles: profiles?.find(p => p.id === alert.user_id)
      }));
    }
  });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-black tracking-tighter text-primary uppercase">Painel de Auditoria</h1>
        <p className="text-muted-foreground">Monitore falhas de salvamento e alertas de segurança do sistema.</p>
      </div>

      {alerts && alerts.length > 0 && (
        <div className="grid gap-4">
          {alerts.map(alert => (
            <Card key={alert.id} className="border-destructive bg-destructive/5 animate-pulse">
              <CardContent className="pt-6">
                <div className="flex items-start gap-4">
                  <AlertTriangle className="h-6 w-6 text-destructive shrink-0" />
                  <div className="flex-1">
                    <h3 className="font-bold text-destructive">ALERTA DE SEGURANÇA: {alert.reason}</h3>
                    <p className="text-sm text-destructive/80">
                      Usuário: <strong>{alert.profiles?.full_name}</strong> detectado com falhas persistentes de RLS.
                    </p>
                    <div className="mt-2 text-[10px] text-destructive/60">
                      Detectado em: {format(new Date(alert.created_at || new Date()), "PPp", { locale: ptBR })}
                    </div>
                  </div>
                  <Button variant="outline" size="sm" className="border-destructive text-destructive hover:bg-destructive hover:text-white"
                    onClick={async () => {
                      // Atualização parcial: invalida só os alertas ativos.
                      // Sem window.location.reload() — preserva rolagem e estado da página.
                      await supabase.from("security_alerts").update({ resolved: true }).eq("id", alert.id);
                      queryClient.invalidateQueries({ queryKey: ["security_alerts_active"] });
                    }}
                  >
                    Marcar como Resolvido
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5" />
                Logs de Falha
              </CardTitle>
              <CardDescription>Filtragem avançada de erros operacionais.</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  placeholder="Filtrar por nome/email..." 
                  className="pl-9 w-[250px]"
                  value={userFilter}
                  onChange={(e) => setUserFilter(e.target.value)}
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Tipo de Erro" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os Erros</SelectItem>
                  <SelectItem value="rls">Permissão/RLS</SelectItem>
                  <SelectItem value="validation">Validação</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data/Hora</TableHead>
                  <TableHead>Usuário</TableHead>
                  <TableHead>Erro Encontrado</TableHead>
                  <TableHead>Ação/Contexto</TableHead>
                  <TableHead className="text-right">Payload</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-10">Carregando...</TableCell></TableRow>
                ) : logs?.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-10">Nenhum log encontrado.</TableCell></TableRow>
                ) : (
                  logs?.map((log: any) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs font-mono">
                        {format(new Date(log.created_at), "dd/MM/yy HH:mm")}
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-bold">{log.profiles?.full_name || "Sistema"}</div>
                        <div className="text-[10px] text-muted-foreground">{log.profiles?.email || log.user_id}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={log.error_message?.includes('42501') ? 'destructive' : 'outline'} className="text-[10px]">
                          {log.error_message}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs italic">{log.context}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => console.log(log.payload)}>
                          Logs JSON
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
