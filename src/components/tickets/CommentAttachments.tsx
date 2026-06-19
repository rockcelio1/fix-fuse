import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getAttachmentSignedUrl } from "@/services/comment-attachments.service";
import { getAttachmentDownloadUrl } from "@/services/fileStorageService";
import { FileText, FileSpreadsheet, File as FileIcon, Download, ImageIcon } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";

interface CommentAttachmentsProps {
  commentId: string;
}

interface Att {
  id: string;
  file_name: string;
  file_size: number | null;
  mime_type: string | null;
  storage_path: string;
  storage_provider?: string | null;
}

function ext(name: string) {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : "";
}

function iconFor(name: string, mime: string | null) {
  const e = ext(name);
  if (mime?.startsWith("image/") || ["jpg","jpeg","png","bmp","webp"].includes(e)) return <ImageIcon className="h-4 w-4" />;
  if (e === "pdf") return <FileText className="h-4 w-4 text-red-500" />;
  if (["xls","xlsx"].includes(e)) return <FileSpreadsheet className="h-4 w-4 text-green-600" />;
  if (["doc","docx"].includes(e)) return <FileText className="h-4 w-4 text-blue-600" />;
  return <FileIcon className="h-4 w-4" />;
}

function isImage(a: Att) {
  return a.mime_type?.startsWith("image/") || ["jpg","jpeg","png","bmp","webp"].includes(ext(a.file_name));
}

function fmtSize(b: number | null) {
  if (!b) return "";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function AttachmentItem({ att }: { att: Att }) {
  const [url, setUrl] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancel = false;
    const loader =
      (att.storage_provider ?? "system_default") === "onedrive"
        ? getAttachmentDownloadUrl(att)
        : getAttachmentSignedUrl(att.storage_path);
    Promise.resolve(loader).then((u) => { if (!cancel) setUrl(u); });
    return () => { cancel = true; };
  }, [att.id, att.storage_path, att.storage_provider]);

  if (isImage(att) && url) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group relative block overflow-hidden rounded border bg-background cursor-pointer"
          title={att.file_name}
        >
          <img src={url} alt={att.file_name} loading="lazy" decoding="async" className="h-20 w-20 object-cover transition group-hover:opacity-90" />
          <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/20">
            <ImageIcon className="h-5 w-5 text-white opacity-0 transition group-hover:opacity-100" />
          </div>
        </button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-3xl">
            <img src={url} alt={att.file_name} className="max-h-[80vh] w-full object-contain" />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="truncate">{att.file_name}</span>
              <a href={url} download={att.file_name} className="inline-flex items-center gap-1 text-primary hover:underline">
                <Download className="h-3.5 w-3.5" /> Baixar
              </a>
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <a
      href={url ?? "#"}
      target="_blank"
      rel="noreferrer"
      download={att.file_name}
      onClick={(e) => { if (!url) e.preventDefault(); }}
      className="inline-flex max-w-[220px] items-center gap-2 rounded border bg-background px-2 py-1 text-xs hover:bg-muted"
      title={att.file_name}
    >
      {iconFor(att.file_name, att.mime_type)}
      <span className="flex-1 truncate">{att.file_name}</span>
      <span className="text-[10px] text-muted-foreground">{fmtSize(att.file_size)}</span>
      <Download className="h-3.5 w-3.5 text-muted-foreground" />
    </a>
  );
}

export function CommentAttachments({ commentId }: CommentAttachmentsProps) {
  const { data } = useQuery({
    queryKey: ["comment-attachments", commentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ticket_attachments")
        .select("id, file_name, file_size, mime_type, storage_path, storage_provider")
        .eq("comment_id", commentId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Att[];
    },
    // Anexos de um comentário são imutáveis após criados. Mantém em cache
    // longo e evita refetch ao trocar de aba ou voltar à página.
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  if (!data || data.length === 0) return null;

  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {data.map((a) => <AttachmentItem key={a.id} att={a} />)}
    </div>
  );
}

export default CommentAttachments;
