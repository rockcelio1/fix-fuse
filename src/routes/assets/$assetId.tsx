import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { 
  ArrowLeft, 
  Monitor, 
  Tag, 
  Calendar, 
  User, 
  Building2, 
  MapPin, 
  FileText,
  History,
  ShieldCheck
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export const Route = createFileRoute("/assets/$assetId")({
  component: AssetDetailPage,
});

function AssetDetailPage() {
  const { assetId } = Route.useParams();
  const navigate = useNavigate();

  const { data: asset, isLoading } = useQuery({
    queryKey: ["asset", assetId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assets")
        .select(`
          *,
          asset_types (*),
          departments (*),
          profiles!assets_responsible_id_fkey (*)
        `)
        .eq("id", assetId)
        .single();

      if (error) throw error;
      return data;
    },
  });

  if (isLoading) return <div className="p-8 text-center">Carregando detalhes do ativo...</div>;
  if (!asset) return <div className="p-8 text-center">Ativo não encontrado.</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate({ to: "/assets" })}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{asset.name}</h1>
          <p className="text-muted-foreground">{asset.patrimony_code || "Sem patrimônio"}</p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Informações Gerais</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1">
                  <Monitor className="h-3 w-3" /> Fabricante / Modelo
                </span>
                <p>{asset.manufacturer || "-"} {asset.model || "-"}</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1">
                  <Tag className="h-3 w-3" /> Número de Série
                </span>
                <p>{asset.serial_number || "-"}</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Data de Aquisição
                </span>
                <p>{asset.acquisition_date ? format(new Date(asset.acquisition_date), "dd/MM/yyyy", { locale: ptBR }) : "-"}</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3" /> Garantia até
                </span>
                <p>{asset.warranty_until ? format(new Date(asset.warranty_until), "dd/MM/yyyy", { locale: ptBR }) : "-"}</p>
              </div>
            </div>
            
            <div className="space-y-1">
              <span className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1">
                <FileText className="h-3 w-3" /> Observações
              </span>
              <p className="text-sm bg-muted/30 p-3 rounded-md min-h-[80px]">
                {asset.notes || "Nenhuma observação registrada."}
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Status e Localização</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase">Status Atual</span>
                <div>
                  <Badge className="w-full justify-center py-1">
                    {asset.status.replace("_", " ").toUpperCase()}
                  </Badge>
                </div>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1">
                  <Building2 className="h-3 w-3" /> Departamento
                </span>
                <p>{asset.departments?.name || "Não atribuído"}</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> Localização Física
                </span>
                <p>{asset.location || "Não informada"}</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1">
                  <User className="h-3 w-3" /> Responsável
                </span>
                <p>{asset.profiles?.full_name || "Ninguém"}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Ações</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <Button variant="outline" className="w-full justify-start">
                <History className="mr-2 h-4 w-4" /> Histórico de Uso
              </Button>
              <Button variant="outline" className="w-full justify-start">
                <FileText className="mr-2 h-4 w-4" /> Imprimir Etiqueta
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
