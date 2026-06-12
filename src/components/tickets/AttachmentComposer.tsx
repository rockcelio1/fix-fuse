import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Paperclip, X, ImageIcon, FileText, FileSpreadsheet, File as FileIcon, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent } from "@/components/ui/dialog";

/**
 * Tipos aceitos:
 *  Imagens: jpg, jpeg, png, bmp, webp
 *  Documentos: pdf, doc, docx, xls, xlsx
 * Bloqueados: exe, msi, bat, cmd, ps1, sh, js, html, zip, rar, 7z, img, iso,
 *             docm, xlsm e qualquer executável/script.
 */
export const ALLOWED_MIME = new Set<string>([
  "image/jpeg",
  "image/png",
  "image/bmp",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);
export const ALLOWED_EXT = new Set<string>([
  "jpg","jpeg","png","bmp","webp","pdf","doc","docx","xls","xlsx",
]);
const BLOCKED_EXT = new Set<string>([
  "exe","msi","bat","cmd","ps1","sh","js","html","htm","zip","rar","7z",
  "img","iso","docm","xlsm","xlsb","xltm","dotm","jar","apk","app",
]);

/**
 * Extrai arquivos colados (clipboard) renomeando prints sem nome para
 * `print_AAAAMMDD_HHMMSS.png`. Retorna array vazio se não houver arquivos.
 */
export function extractClipboardFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  const items = data.items;
  const files: File[] = [];
  if (items) {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.kind === "file") {
        const f = it.getAsFile();
        if (!f) continue;
        if (!f.name || f.name === "image.png" || f.name === "") {
          const ts = new Date();
          const pad = (n: number) => String(n).padStart(2, "0");
          const name = `print_${ts.getFullYear()}${pad(ts.getMonth() + 1)}${pad(ts.getDate())}_${pad(ts.getHours())}${pad(ts.getMinutes())}${pad(ts.getSeconds())}.png`;
          files.push(new File([f], name, { type: f.type || "image/png" }));
        } else {
          files.push(f);
        }
      }
    }
  }
  return files;
}

/**
 * Aplica validação e adiciona arquivos a uma lista existente de anexos pendentes.
 * Pode ser usado fora do componente (ex.: paste direto em um textarea).
 */
export function appendPendingAttachments(
  current: PendingAttachment[],
  files: File[],
): { next: PendingAttachment[]; errors: string[]; added: number } {
  const next = [...current];
  const errors: string[] = [];
  let added = 0;
  for (const file of files) {
    if (next.length >= MAX_FILES) { errors.push("Máximo de 10 arquivos por envio."); break; }
    const ext = (file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]) || "";
    if (BLOCKED_EXT.has(ext)) { errors.push(`${file.name}: Formato não permitido por segurança.`); continue; }
    if (!ALLOWED_EXT.has(ext) && !ALLOWED_MIME.has(file.type)) {
      errors.push(`${file.name}: Formato não permitido. Utilize imagem, PDF, Word ou Excel.`); continue;
    }
    if (file.size > MAX_FILE_SIZE) { errors.push(`${file.name}: Acima de 10 MB.`); continue; }
    if (next.some((a) => a.file.name === file.name && a.file.size === file.size)) continue;
    const total = next.reduce((s, a) => s + a.file.size, 0) + file.size;
    if (total > MAX_TOTAL_SIZE) { errors.push("Total acima de 50 MB por comentário."); break; }
    const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
    next.push({ id: crypto.randomUUID(), file, previewUrl });
    added++;
  }
  return { next, errors, added };
}



export const MAX_FILES = 10;
export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
export const MAX_TOTAL_SIZE = 50 * 1024 * 1024; // 50 MB

export interface PendingAttachment {
  id: string;
  file: File;
  previewUrl?: string;
}

interface AttachmentComposerProps {
  attachments: PendingAttachment[];
  onChange: (next: PendingAttachment[]) => void;
  disabled?: boolean;
  uploading?: boolean;
  className?: string;
  /** Texto da dica (varia por contexto). */
  hint?: string;
}

function extFromName(name: string): string {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : "";
}

function validateFile(file: File): string | null {
  const ext = extFromName(file.name);
  if (BLOCKED_EXT.has(ext)) return "Formato não permitido por segurança.";
  if (!ALLOWED_EXT.has(ext) && !ALLOWED_MIME.has(file.type)) {
    return "Formato não permitido. Utilize imagem, PDF, Word ou Excel.";
  }
  if (file.size > MAX_FILE_SIZE) return "Arquivo acima do limite de 10 MB.";
  return null;
}

function iconFor(file: File) {
  const ext = extFromName(file.name);
  if (file.type.startsWith("image/")) return <ImageIcon className="h-4 w-4" />;
  if (ext === "pdf") return <FileText className="h-4 w-4 text-red-500" />;
  if (["xls","xlsx"].includes(ext)) return <FileSpreadsheet className="h-4 w-4 text-green-600" />;
  if (["doc","docx"].includes(ext)) return <FileText className="h-4 w-4 text-blue-600" />;
  return <FileIcon className="h-4 w-4" />;
}

function fmtSize(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

export function AttachmentComposer({
  attachments,
  onChange,
  disabled,
  uploading,
  className,
  hint = "Dica: cole um print com Ctrl+V ou arraste arquivos aqui.",
}: AttachmentComposerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState<string>("");

  const addFiles = useCallback(
    (files: File[], opts?: { silent?: boolean }) => {
      if (!files.length) return;
      const current = attachments;
      const next: PendingAttachment[] = [...current];
      const errors: string[] = [];
      let added = 0;

      for (const file of files) {
        if (next.length >= MAX_FILES) {
          errors.push("Máximo de 10 arquivos por envio.");
          break;
        }
        const err = validateFile(file);
        if (err) { errors.push(`${file.name}: ${err}`); continue; }

        // Evita duplicatas (mesmo nome + tamanho)
        if (next.some((a) => a.file.name === file.name && a.file.size === file.size)) {
          continue;
        }

        const total = next.reduce((s, a) => s + a.file.size, 0) + file.size;
        if (total > MAX_TOTAL_SIZE) {
          errors.push("Total acima de 50 MB por comentário.");
          break;
        }

        const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
        next.push({ id: crypto.randomUUID(), file, previewUrl });
        added++;
      }

      if (added > 0) onChange(next);
      if (!opts?.silent && errors.length) errors.forEach((e) => toast.error(e));
    },
    [attachments, onChange],
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.kind === "file") {
          const f = it.getAsFile();
          if (f) {
            // Renomear prints sem nome
            if (!f.name || f.name === "image.png" || f.name === "") {
              const ts = new Date();
              const pad = (n: number) => String(n).padStart(2, "0");
              const name = `print_${ts.getFullYear()}${pad(ts.getMonth() + 1)}${pad(ts.getDate())}_${pad(ts.getHours())}${pad(ts.getMinutes())}${pad(ts.getSeconds())}.png`;
              files.push(new File([f], name, { type: f.type || "image/png" }));
            } else {
              files.push(f);
            }
          }
        }
      }
      if (files.length) {
        e.preventDefault();
        addFiles(files);
        toast.success("Print adicionado ao comentário.");
      }
    },
    [addFiles],
  );

  const remove = (id: string) => {
    const target = attachments.find((a) => a.id === id);
    if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
    onChange(attachments.filter((a) => a.id !== id));
  };

  return (
    <div
      className={cn("space-y-2", className)}
      onPaste={handlePaste}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const files = Array.from(e.dataTransfer.files ?? []);
        if (files.length) addFiles(files);
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || uploading || attachments.length >= MAX_FILES}
          onClick={() => inputRef.current?.click()}
          className="gap-2"
        >
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
          Anexar arquivo
        </Button>
        <span
          className="inline-flex items-center rounded-full bg-gradient-to-r from-orange-500 to-amber-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm"
          title="Novidade disponível"
        >
          NOVO
        </span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        accept=".jpg,.jpeg,.png,.bmp,.webp,.pdf,.doc,.docx,.xls,.xlsx,image/jpeg,image/png,image/bmp,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          addFiles(files);
          e.target.value = "";
        }}
      />

      {dragOver && (
        <div className="rounded-md border-2 border-dashed border-primary/60 bg-primary/5 px-3 py-2 text-xs text-primary">
          Solte aqui para anexar.
        </div>
      )}

      {attachments.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {attachments.map((a) => (
            <li
              key={a.id}
              className="group relative flex items-center gap-2 rounded-md border bg-muted/40 px-2 py-1 text-xs"
            >
              {a.previewUrl ? (
                <button
                  type="button"
                  onClick={() => { setPreviewUrl(a.previewUrl!); setPreviewName(a.file.name); }}
                  className="relative block h-10 w-10 overflow-hidden rounded object-cover cursor-pointer"
                  title="Clique para visualizar"
                >
                  <img src={a.previewUrl} alt={a.file.name} className="h-full w-full object-cover" />
                </button>
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded bg-background">{iconFor(a.file)}</span>
              )}
              <div className="max-w-[180px]">
                <p className="truncate font-medium" title={a.file.name}>{a.file.name}</p>
                <p className="text-[10px] text-muted-foreground">{fmtSize(a.file.size)}</p>
              </div>
              <button
                type="button"
                aria-label={`Remover ${a.file.name}`}
                disabled={uploading}
                onClick={() => remove(a.id)}
                className="ml-1 rounded p-1 text-muted-foreground hover:bg-background hover:text-destructive disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!previewUrl} onOpenChange={(open) => { if (!open) setPreviewUrl(null); }}>
        <DialogContent className="max-w-3xl">
          {previewUrl && (
            <>
              <img src={previewUrl} alt={previewName} className="max-h-[80vh] w-full object-contain" />
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="truncate">{previewName}</span>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default AttachmentComposer;
