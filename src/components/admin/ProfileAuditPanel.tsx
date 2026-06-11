import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ShieldAlert, Clock, User, FileJson } from "lucide-react";

export function ProfileAuditPanel() {
  const { data: logs, isLoading } = useQuery({
    queryKey: ["profile_save_logs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profile_save_logs")
        .select(`
          *,
          profiles:user_id (email, full_name)
        `)
        .order("created_at", { ascending: false })
        .limit(50);
      
      if (error) throw error;
      return data;
    },
  });

  if (isLoading) return <div className="p-8 text-center">Carregando auditoria...</div>;

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-destructive" />
          <CardTitle>Auditoria de Falhas (Perfil)</CardTitle>
        </div>
        <CardDescription>
          Últimas 50 falhas registradas ao tentar salvar dados do solicitante.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[180px]"><div className="flex items-center gap-1"><Clock className="h-4 w-4"/> Horário</div></TableHead>
                <TableHead><div className="flex items-center gap-1"><User className="h-4 w-4"/> Usuário</div></TableHead>
                <TableHead>Erro</TableHead>
                <TableHead className="text-right"><div className="flex items-center justify-end gap-1"><FileJson className="h-4 w-4"/> Dados</div></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs?.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                    Nenhuma falha registrada recentemente.
                  </TableCell>
                </TableRow>
              ) : (
                logs?.map((log: any) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs">
                      {format(new Date(log.created_at), "dd/MM/yyyy HH:mm:ss", { locale: ptBR })}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium text-xs">{log.profiles?.full_name || "N/A"}</span>
                        <span className="text-[10px] text-muted-foreground">{log.profiles?.email || log.user_id}</span>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[300px]">
                      <Badge variant="outline" className="text-[10px] border-destructive/50 text-destructive">
                        {log.error_message}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant="secondary" className="cursor-help" title={JSON.stringify(log.payload, null, 2)}>
                        Ver JSON
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
