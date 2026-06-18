import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Paperclip, Download, FileText, ImageIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  ticketId: string;
  /** Quando true, inclui anexos marcados como internos (apenas staff). */
  includeInternal?: boolean;
}

interface AttachmentRow {
  id: string;
  storage_path: string;
  file_name: string;
  file_size: number | null;
  mime_type: string | null;
  is_internal: boolean | null;
  comment_id: string | null;
  created_at: string;
}

function formatSize(bytes: number | null) {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function TicketAttachmentsList({ ticketId, includeInternal = false }: Props) {
  const { data: attachments = [], isLoading } = useQuery({
    queryKey: ["ticket-attachments", ticketId, includeInternal],
    queryFn: async () => {
      // Apenas anexos do próprio chamado (sem comment_id) — anexos de comentários
      // já são exibidos junto ao comentário correspondente.
      let query = supabase
        .from("ticket_attachments")
        .select("id, storage_path, file_name, file_size, mime_type, is_internal, comment_id, created_at")
        .eq("ticket_id", ticketId)
        .is("comment_id", null)
        .order("created_at", { ascending: true });

      if (!includeInternal) {
        query = query.eq("is_internal", false);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as AttachmentRow[];
    },
    enabled: !!ticketId,
  });

  const handleDownload = async (att: AttachmentRow) => {
    const { data, error } = await supabase.storage
      .from("ticket-attachments")
      .createSignedUrl(att.storage_path, 60, { download: att.file_name });
    if (error || !data?.signedUrl) {
      toast.error("Não foi possível gerar o link do arquivo");
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  };

  if (isLoading) return null;
  if (!attachments.length) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <Paperclip className="h-5 w-5 text-primary" />
          Anexos do Chamado ({attachments.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {attachments.map((att) => {
            const isImage = (att.mime_type ?? "").startsWith("image/");
            const Icon = isImage ? ImageIcon : FileText;
            return (
              <li
                key={att.id}
                className="flex items-center justify-between gap-3 py-2"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{att.file_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatSize(att.file_size)}
                      {att.mime_type ? ` • ${att.mime_type}` : ""}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleDownload(att)}
                >
                  <Download className="h-4 w-4 mr-1" />
                  Baixar
                </Button>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
