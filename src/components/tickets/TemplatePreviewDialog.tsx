import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FileText, Check, X } from "lucide-react";
import type { TicketTemplate } from "@/lib/ticket-templates";

interface TemplatePreviewDialogProps {
  open: boolean;
  template: TicketTemplate | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Shows the full ticket draft generated from the chosen template so the user
 * can confirm title, category, subcategory and the description text before
 * the form is populated.
 *
 * The dialog is responsive and the description preview is resizable
 * (vertical) so the user can enlarge or shrink the reading area.
 */
export function TemplatePreviewDialog({
  open,
  template,
  onConfirm,
  onCancel,
}: TemplatePreviewDialogProps) {
  if (!template) return null;
  return (
    <Dialog open={open} onOpenChange={(o) => (!o ? onCancel() : undefined)}>
      <DialogContent
        className="
          w-[min(96vw,860px)]
          max-w-[96vw]
          max-h-[92vh]
          p-0
          flex flex-col
          overflow-hidden
        "
      >
        <DialogHeader className="px-5 pt-5">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <FileText className="h-5 w-5 text-primary" />
            Pré-visualização do chamado
          </DialogTitle>
          <DialogDescription>
            Confira o conteúdo gerado a partir do modelo. Você poderá editar
            qualquer campo após confirmar.
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 pb-3 space-y-3 overflow-y-auto flex-1">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wide opacity-60">
              Título / Assunto
            </div>
            <div className="font-medium text-sm sm:text-base break-words">
              {template.title}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary" className="text-xs">
              Categoria: {template.categoryName}
            </Badge>
            <Badge variant="secondary" className="text-xs">
              Subcategoria: {template.subcategoryName}
            </Badge>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wide opacity-60 mb-1">
              Relato do problema / sugestão
            </div>
            <textarea
              readOnly
              value={template.description}
              className="
                w-full
                min-h-[180px]
                h-[40vh]
                resize-y
                rounded-md border border-input bg-muted/40
                p-3 text-sm leading-relaxed
                font-sans
                focus:outline-none focus:ring-2 focus:ring-ring
              "
            />
            <div className="text-[10px] text-muted-foreground mt-1">
              Arraste o canto inferior direito para aumentar ou diminuir esta
              área de leitura.
            </div>
          </div>
        </div>

        <DialogFooter className="px-5 py-3 border-t bg-background gap-2 sm:gap-2 flex-col sm:flex-row">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="w-full sm:w-auto"
          >
            <X className="h-4 w-4 mr-1" /> Cancelar
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            className="w-full sm:w-auto"
          >
            <Check className="h-4 w-4 mr-1" /> Confirmar e usar modelo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
