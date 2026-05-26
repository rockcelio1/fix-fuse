import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Plus, 
  Search, 
  Monitor, 
  Smartphone, 
  Laptop, 
  Printer, 
  Cpu, 
  MoreVertical, 
  Eye, 
  Edit 
} from "lucide-react";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/assets/")({
  component: AssetListPage,
});

const statusMap: Record<string, { label: string; color: string }> = {
  disponivel: { label: "Disponível", color: "bg-green-500 hover:bg-green-600" },
  em_uso: { label: "Em Uso", color: "bg-blue-500 hover:bg-blue-600" },
  manutencao: { label: "Manutenção", color: "bg-orange-500 hover:bg-orange-600" },
  descartado: { label: "Descartado", color: "bg-slate-500 hover:bg-slate-600" },
  furtado_extraviado: { label: "Furtado/Extraviado", color: "bg-red-500 hover:bg-red-600" },
};

const iconMap: Record<string, any> = {
  "Computador": Monitor,
  "Notebook": Laptop,
  "Smartphone": Smartphone,
  "Impressora": Printer,
  "Servidor": Cpu,
};

function AssetListPage() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");

  const { data: assets, isLoading } = useQuery({
    queryKey: ["assets"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assets")
        .select(`
          *,
          asset_types (name, icon),
          departments (name),
          profiles!assets_responsible_id_fkey (full_name)
        `)
        .order("name", { ascending: true });

      if (error) throw error;
      return data;
    },
  });

  const filteredAssets = assets?.filter((asset) => 
    asset.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    asset.patrimony_code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    asset.serial_number?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Gestão de Ativos</h1>
          <p className="text-muted-foreground">
            Controle e inventário de equipamentos e recursos de TI.
          </p>
        </div>
        <Button onClick={() => navigate({ to: "/assets/new" })}>
          <Plus className="mr-2 h-4 w-4" /> Novo Ativo
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="relative w-full md:w-96">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Pesquisar por nome, patrimônio ou serial..."
                className="pl-9"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8 text-muted-foreground">
              Carregando ativos...
            </div>
          ) : filteredAssets?.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Monitor className="h-12 w-12 text-muted-foreground/50 mb-4" />
              <h3 className="text-lg font-medium">Nenhum ativo encontrado</h3>
              <p className="text-muted-foreground max-w-sm mx-auto mt-2">
                Não encontramos nenhum ativo registrado no sistema.
              </p>
              <Button 
                variant="outline" 
                className="mt-4"
                onClick={() => navigate({ to: "/assets/new" })}
              >
                Cadastrar Primeiro Ativo
              </Button>
            </div>
          ) : (
            <div className="rounded-md border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ativo</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Patrimônio</TableHead>
                    <TableHead>Departamento</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAssets?.map((asset) => {
                    const Icon = iconMap[asset.asset_types?.name || ""] || Cpu;
                    return (
                      <TableRow key={asset.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="bg-primary/10 p-2 rounded text-primary">
                              <Icon className="h-4 w-4" />
                            </div>
                            <div>
                              <div className="font-medium">{asset.name}</div>
                              <div className="text-xs text-muted-foreground">{asset.manufacturer} {asset.model}</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>{asset.asset_types?.name || "N/A"}</TableCell>
                        <TableCell className="font-mono text-xs">{asset.patrimony_code || "N/A"}</TableCell>
                        <TableCell>{asset.departments?.name || "N/A"}</TableCell>
                        <TableCell>
                          <Badge className={statusMap[asset.status]?.color}>
                            {statusMap[asset.status]?.label || asset.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon">
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => navigate({ to: "/assets/$assetId", params: { assetId: asset.id } })}>
                                <Eye className="mr-2 h-4 w-4" /> Detalhes
                              </DropdownMenuItem>
                              <DropdownMenuItem>
                                <Edit className="mr-2 h-4 w-4" /> Editar
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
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
    </div>
  );
}
