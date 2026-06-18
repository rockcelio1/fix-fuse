import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  PhoneField,
  parseStoredPhone,
  buildStoredPhone,
  isPhoneComplete,
  type PhoneFieldValue,
} from "@/components/forms/PhoneField";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ticketId: string;
  initial: {
    requester_full_name?: string | null;
    requester_job_title?: string | null;
    requester_phone?: string | null;
  };
}

/**
 * Diálogo de edição dos dados do solicitante registrados no chamado.
 * Atualiza apenas o snapshot em `tickets` — não altera o perfil do usuário.
 */
export function EditRequesterDialog({ open, onOpenChange, ticketId, initial }: Props) {
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [phone, setPhone] = useState<PhoneFieldValue>({ ddd: "", local: "" });
  const [touchedPhone, setTouchedPhone] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFullName(initial.requester_full_name || "");
    setJobTitle(initial.requester_job_title || "");
    setPhone(parseStoredPhone(initial.requester_phone));
    setTouchedPhone(false);
  }, [open, initial.requester_full_name, initial.requester_job_title, initial.requester_phone]);

  const nameWords = fullName.trim().split(/\s+/).filter((w) => w.length >= 2);
  const nameInvalid = fullName.trim().length > 0 && nameWords.length < 2;
  const phoneHasInput = Boolean(phone.ddd || phone.local);
  const phoneInvalid = phoneHasInput && !isPhoneComplete(phone);
  const canSave = !saving && !nameInvalid && !phoneInvalid;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    const { error } = await supabase
      .from("tickets")
      .update({
        requester_full_name: fullName.trim() || null,
        requester_job_title: jobTitle.trim() || null,
        requester_phone: phoneHasInput ? buildStoredPhone(phone) : null,
      })
      .eq("id", ticketId);
    setSaving(false);

    if (error) {
      toast.error("Não foi possível atualizar os dados", { description: error.message });
      return;
    }
    toast.success("Dados do solicitante atualizados.");
    qc.invalidateQueries({ queryKey: ["ticket", ticketId] });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar dados do solicitante</DialogTitle>
          <DialogDescription>
            Atualiza apenas as informações registradas neste chamado. Não altera o perfil do usuário.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="er-name">Nome completo</Label>
            <Input
              id="er-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nome e sobrenome"
              aria-invalid={nameInvalid || undefined}
            />
            {nameInvalid && (
              <p className="text-xs text-destructive">Informe pelo menos nome e sobrenome.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="er-job">Cargo</Label>
            <Input
              id="er-job"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="Ex: Analista Administrativo"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Telefone</Label>
            <div onBlur={() => setTouchedPhone(true)}>
              <PhoneField
                value={phone}
                onChange={setPhone}
                invalid={touchedPhone && phoneInvalid}
              />
            </div>
            {touchedPhone && phoneInvalid && (
              <p className="text-xs text-destructive">
                Selecione um DDD válido e informe os 9 dígitos do número.
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={!canSave}>
            {saving ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
