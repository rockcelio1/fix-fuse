import { createFileRoute } from "@tanstack/react-router";
import { MicrosoftIntegration } from "@/components/admin/MicrosoftIntegration";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/admin")({
  component: AdminPage,
});

function AdminPage() {
  const [participants, setParticipants] = useState<any[]>([]);

  useEffect(() => {
    fetchParticipants();
  }, []);

  const fetchParticipants = async () => {
    const { data } = await supabase.from("participants").select("*").order("full_name");
    if (data) setParticipants(data);
  };

  return (
    <div className="container mx-auto py-6 space-y-8">
      <MicrosoftIntegration />
      
      <Card>
        <CardHeader>
          <CardTitle>Participantes do Fluxo</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>E-mail</TableHead>
                <TableHead>Cargo</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead>Status MS</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {participants.map(p => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.full_name}</TableCell>
                  <TableCell>{p.email}</TableCell>
                  <TableCell>{p.job_title}</TableCell>
                  <TableCell>
                    <Badge variant={p.origin === "office_365" ? "default" : "secondary"}>
                      {p.origin === "office_365" ? "Office 365" : "Manual"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={p.is_active_microsoft ? "secondary" : "destructive"}>
                      {p.is_active_microsoft ? "Ativo" : "Inativo"}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
