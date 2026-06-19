import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Paperclip,
  Download,
  FileText,
  ImageIcon,
  Eye,
  ExternalLink,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getAttachmentDownloadUrl } from "@/services/fileStorageService";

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
  storage_provider?: string | null;
}

interface PreviewState {
  url: string;
  att: AttachmentRow;
  kind: "image" | "pdf" | "video" | "audio" | "text" | "other";
}

function formatSize(bytes: number | null) {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function detectKind(mime: string | null, fileName: string): PreviewState["kind"] {
  const m = (mime ?? "").toLowerCase();
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  if (m.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"].includes(ext)) return "image";
  if (m === "application/pdf" || ext === "pdf") return "pdf";
  if (m.startsWith("video/")) return "video";
  if (m.startsWith("audio/")) return "audio";
  if (m.startsWith("text/") || ["txt", "log", "md", "json", "csv"].includes(ext)) return "text";
  return "other";
}

export function TicketAttachmentsList({ ticketId, includeInternal = false }: Props) {
  const [preview, setPreview] = useState<PreviewState | null>(null);

  const { data: attachments = [], isLoading } = useQuery({
    queryKey: ["ticket-attachments", ticketId, includeInternal],
    queryFn: async () => {
      let query = supabase
        .from("ticket_attachments")
        .select("id, storage_path, file_name, file_size, mime_type, is_internal, comment_id, created_at, storage_provider")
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

  const getSignedUrl = async (att: AttachmentRow, forceDownload = false) => {
    if ((att.storage_provider ?? "system_default") === "onedrive") {
      const url = await getAttachmentDownloadUrl(att);
      if (!url) {
        toast.error("Não foi possível gerar o link do arquivo (OneDrive).");
        return null;
      }
      return url;
    }
    const { data, error } = await supabase.storage
      .from("ticket-attachments")
      .createSignedUrl(
        att.storage_path,
        60 * 10,
        forceDownload ? { download: att.file_name } : undefined,
      );
    if (error || !data?.signedUrl) {
      toast.error("Não foi possível gerar o link do arquivo");
      return null;
    }
    return data.signedUrl;
  };

  const handlePreview = async (att: AttachmentRow) => {
    const kind = detectKind(att.mime_type, att.file_name);
    const url = await getSignedUrl(att);
    if (!url) return;
    if (kind === "other") {
      // Sem visualização nativa: abre em nova aba.
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    setPreview({ url, att, kind });
  };

  const handleDownload = async (att: AttachmentRow) => {
    const url = await getSignedUrl(att, true);
    if (!url) return;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  if (isLoading) return null;
  if (!attachments.length) return null;

  const images = attachments.filter(
    (a) => detectKind(a.mime_type, a.file_name) === "image",
  );
  const others = attachments.filter(
    (a) => detectKind(a.mime_type, a.file_name) !== "image",
  );

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Paperclip className="h-5 w-5 text-primary" />
            Anexos do Chamado ({attachments.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {images.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {images.map((att) => (
                <InlineImage
                  key={att.id}
                  att={att}
                  onClick={() => handlePreview(att)}
                />
              ))}
            </div>
          )}

          {others.length > 0 && (
            <ul className="divide-y divide-border">
              {others.map((att) => {
                const kind = detectKind(att.mime_type, att.file_name);
                const Icon = kind === "pdf" ? FileText : FileText;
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
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handlePreview(att)}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        Visualizar
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleDownload(att)}
                      >
                        <Download className="h-4 w-4 mr-1" />
                        Baixar
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-w-5xl w-full p-0 overflow-hidden">
          <DialogHeader className="px-6 pt-6">
            <DialogTitle className="flex items-center justify-between gap-3 pr-6">
              <span className="truncate">{preview?.att.file_name}</span>
              {preview && (
                <div className="flex gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      window.open(preview.url, "_blank", "noopener,noreferrer")
                    }
                  >
                    <ExternalLink className="h-4 w-4 mr-1" />
                    Nova aba
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleDownload(preview.att)}
                  >
                    <Download className="h-4 w-4 mr-1" />
                    Baixar
                  </Button>
                </div>
              )}
            </DialogTitle>
          </DialogHeader>
          <div className="px-6 pb-6 pt-2">
            {preview?.kind === "image" && (
              <img
                src={preview.url}
                alt={preview.att.file_name}
                className="max-h-[75vh] w-full object-contain rounded-md bg-muted"
              />
            )}
            {preview?.kind === "pdf" && (
              <iframe
                src={preview.url}
                title={preview.att.file_name}
                className="w-full h-[75vh] rounded-md border bg-muted"
              />
            )}
            {preview?.kind === "video" && (
              <video
                src={preview.url}
                controls
                className="w-full max-h-[75vh] rounded-md bg-black"
              />
            )}
            {preview?.kind === "audio" && (
              <audio src={preview.url} controls className="w-full" />
            )}
            {preview?.kind === "text" && (
              <iframe
                src={preview.url}
                title={preview.att.file_name}
                className="w-full h-[75vh] rounded-md border bg-background"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function InlineImage({
  att,
  onClick,
}: {
  att: AttachmentRow;
  onClick: () => void;
}) {
  const { data: url } = useQuery({
    queryKey: ["attachment-thumb", att.id],
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from("ticket-attachments")
        .createSignedUrl(att.storage_path, 60 * 10);
      if (error) throw error;
      return data?.signedUrl ?? null;
    },
    staleTime: 1000 * 60 * 5,
  });

  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative aspect-square overflow-hidden rounded-md border bg-muted hover:ring-2 hover:ring-primary transition"
      title={att.file_name}
    >
      {url ? (
        <img
          src={url}
          alt={att.file_name}
          className="h-full w-full object-cover group-hover:scale-105 transition"
          loading="lazy"
        />
      ) : (
        <div className="h-full w-full flex items-center justify-center">
          <ImageIcon className="h-6 w-6 text-muted-foreground" />
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2">
        <p className="text-xs text-white truncate">{att.file_name}</p>
      </div>
    </button>
  );
}
