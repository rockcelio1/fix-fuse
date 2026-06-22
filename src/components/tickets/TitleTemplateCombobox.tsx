import * as React from "react";
import { ChevronsUpDown, FileText, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  TICKET_TEMPLATES,
  searchTemplates,
  type TicketTemplate,
} from "@/lib/ticket-templates";

interface TitleTemplateComboboxProps {
  value: string;
  onChange: (value: string) => void;
  onSelectTemplate: (template: TicketTemplate) => void;
  invalid?: boolean;
  placeholder?: string;
  id?: string;
}

/**
 * Title input with an attached template picker.
 * - Free typing is allowed (writes through onChange).
 * - The arrow button toggles a list of templates.
 * - As the user types, the most similar templates (accent-insensitive) are shown.
 * - Selecting a template calls onSelectTemplate so the parent can fill the rest
 *   of the form and show a preview.
 */
export function TitleTemplateCombobox({
  value,
  onChange,
  onSelectTemplate,
  invalid,
  placeholder,
  id,
}: TitleTemplateComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const matches = React.useMemo<TicketTemplate[]>(() => {
    const list = searchTemplates(value || "");
    return list.length ? list : TICKET_TEMPLATES;
  }, [value]);

  return (
    <div className="relative w-full">
      <div className="flex w-full items-stretch gap-2">
        <Input
          id={id}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (!open) setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder || "Digite o título ou escolha um modelo"}
          className={cn("flex-1", invalid && "border-2 border-destructive ring-4 ring-destructive/40")}
          autoComplete="off"
          aria-haspopup="listbox"
          aria-expanded={open}
        />
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Mostrar modelos de chamado"
              className="shrink-0"
            >
              <ChevronsUpDown className="h-4 w-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            sideOffset={6}
            className="w-[min(92vw,520px)] p-0 max-h-[60vh] overflow-auto"
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            <div className="border-b px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5" />
              Modelos sugeridos
            </div>
            {matches.length === 0 ? (
              <div className="px-3 py-4 text-sm text-muted-foreground">
                Nenhum modelo corresponde. Você pode continuar digitando para
                criar um novo título.
              </div>
            ) : (
              <ul role="listbox" className="py-1">
                {matches.map((tpl) => (
                  <li key={tpl.id}>
                    <button
                      type="button"
                      role="option"
                      onClick={() => {
                        onSelectTemplate(tpl);
                        setOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-accent focus:bg-accent focus:outline-none flex gap-2 items-start"
                    >
                      <FileText className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <div className="font-medium text-sm leading-snug">
                          {tpl.title}
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {tpl.categoryName} • {tpl.subcategoryName}
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="border-t px-3 py-2 text-[11px] text-muted-foreground">
              Dica: continue digitando para refinar ou para criar um título novo.
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}
