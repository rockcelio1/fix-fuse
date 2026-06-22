import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { UserCog, Save, Trash2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { handleError } from "@/lib/errors";
import { toast } from "sonner";
import { PhoneField, parseStoredPhone, isPhoneComplete } from "@/components/forms/PhoneField";
import { isValidDDD } from "@/lib/br-ddd";

type FieldErrors = {
  full_name?: string;
  ddd?: string;
  phone?: string;
  patrimony?: string;
};

/** Normaliza telefone para storage no padrão canônico (DD) xxxxx-xxxx, ou null se vazio. */
export function normalizeRequesterPhone(ddd: string, phone: string): string | null {
  const d = (ddd || "").replace(/\D/g, "");
  const p = (phone || "").replace(/\D/g, "");
  if (!p) return null;
  return `(${d}) ${p.slice(0, 5)}-${p.slice(5, 9)}`;
}

/** Valida campos do solicitante. Retorna objeto de erros por campo (vazio = válido). */
export function validateRequesterFields(form: {
  full_name: string;
  ddd: string;
  phone: string;
  patrimony: string;
}): FieldErrors {
  const errs: FieldErrors = {};
  if (form.full_name.trim()) {
    const words = form.full_name.trim().split(/\s+/).filter((w) => w.length >= 2);
    if (words.length < 2) errs.full_name = "Informe pelo menos nome e sobrenome.";
  }
  const phoneDigits = (form.phone || "").replace(/\D/g, "");
  if (phoneDigits.length > 0) {
    if (!isValidDDD(form.ddd)) errs.ddd = "Selecione um DDD válido do Brasil.";
    if (phoneDigits.length !== 9) {
      errs.phone = "Telefone deve ter exatamente 9 dígitos após o DDD.";
    } else if (phoneDigits[0] !== "9") {
      errs.phone = "Número de celular deve começar com 9.";
    }
  }
  if (form.patrimony && !/^\d{6}$/.test(form.patrimony)) {
    errs.patrimony = "Patrimônio precisa ter exatamente 6 algarismos.";
  }
  return errs;
}

export function PrefilledProfileCard() {
  const { user } = useCurrentUser();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [form, setForm] = useState({
    full_name: "",
    job_title: "",
    ddd: "27",
    phone: "",
    patrimony: "",
    location_unit: "" as "" | "vale" | "sede",
  });

  useEffect(() => {
    if (!user?.id) return;
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from("profiles")
        .select("full_name, job_title, phone, patrimony, location_unit")
        .eq("id", user.id)
        .maybeSingle();
      if (data) {
        const p: any = data;
        const parts = parseStoredPhone(p.phone);
        setForm({
          full_name: p.full_name || "",
          job_title: p.job_title || "",
          ddd: parts.ddd || "27",
          phone: parts.local,
          patrimony: p.patrimony || "",
          location_unit: (p.location_unit as any) || "",
        });
      }
      setLoading(false);
    })();
  }, [user?.id]);

  const handleSave = async () => {
    if (!user?.id) return;
    const errs = validateRequesterFields(form);
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      // Auditoria: registra a tentativa bloqueada por validação
      try {
        await supabase.rpc("log_profile_error", {
          p_user_id: user.id,
          p_error: `validation_blocked: ${Object.entries(errs).map(([k, v]) => `${k}=${v}`).join(" | ")}`,
          p_payload: { form, errors: errs } as any,
        });
      } catch {}
      toast.error("Corrija os campos destacados antes de salvar.");
      return;
    }

    setSaving(true);
    const payload: any = {
      full_name: form.full_name || null,
      job_title: form.job_title || null,
      phone: normalizeRequesterPhone(form.ddd, form.phone),
      patrimony: form.patrimony || null,
      location_unit: form.location_unit || null,
    };

    try {
      const { error } = await supabase.from("profiles").update(payload).eq("id", user.id);

      if (error) {
        await supabase.rpc("log_profile_error", {
          p_user_id: user.id,
          p_error: error.message,
          p_payload: payload,
        });
        handleError(error, {
          context: "profile.update_prefilled",
          fallbackMessage: "Erro, dados não foram salvos.",
        });
        return;
      }

      toast.success("Dados salvos com sucesso!", {
        description: "Suas informações foram atualizadas e serão usadas nos novos chamados.",
      });
    } catch (err) {
      handleError(err, {
        context: "profile.update_prefilled_exception",
        fallbackMessage: "Erro inesperado ao salvar os dados.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    if (!user?.id) return;
    if (!confirm("Remover todos os dados pré-preenchidos? Você precisará informá-los novamente no próximo chamado.")) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        job_title: null,
        phone: null,
        patrimony: null,
        location_unit: null,
        last_ticket_titles: [],
      } as any)
      .eq("id", user.id);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setForm({ ...form, job_title: "", ddd: "27", phone: "", patrimony: "", location_unit: "" });
    setErrors({});
    toast.success("Dados pré-preenchidos removidos.");
  };

  return (
    <Card className="md:col-span-2">
      <CardHeader>
        <div className="flex items-center gap-2">
          <UserCog className="h-5 w-5 text-primary" />
          <CardTitle>Dados pré-preenchidos para novos chamados</CardTitle>
        </div>
        <CardDescription>
          Esses dados são usados automaticamente ao abrir um novo chamado. Edite ou remova quando quiser.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="py-6 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pref-full-name">Nome completo</Label>
                <Input
                  id="pref-full-name"
                  value={form.full_name}
                  onChange={(e) => {
                    const full_name = e.target.value;
                    setForm({ ...form, full_name });
                    setErrors((prev) => ({ ...prev, full_name: undefined }));
                  }}
                  placeholder="Ex: Maria Silva"
                  aria-invalid={!!errors.full_name || undefined}
                  aria-describedby={errors.full_name ? "pref-full-name-error" : undefined}
                  className={errors.full_name ? "border-destructive ring-2 ring-destructive/40" : ""}
                />
                {errors.full_name && (
                  <p id="pref-full-name-error" role="alert" className="text-xs text-destructive">
                    {errors.full_name}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Cargo exercido</Label>
                <Input
                  value={form.job_title}
                  onChange={(e) => setForm({ ...form, job_title: e.target.value })}
                  placeholder="Ex: Analista Administrativo"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Telefone</Label>
                <PhoneField
                  value={{ ddd: form.ddd, local: form.phone }}
                  onChange={(v) => {
                    setForm({ ...form, ddd: v.ddd, phone: v.local });
                    setErrors((prev) => ({ ...prev, ddd: undefined, phone: undefined }));
                  }}
                  invalid={
                    !!errors.ddd ||
                    !!errors.phone ||
                    (form.phone.length > 0 &&
                      !isPhoneComplete({ ddd: form.ddd, local: form.phone }))
                  }
                />
                {(errors.ddd || errors.phone) ? (
                  <p role="alert" className="text-xs text-destructive">
                    {errors.ddd || errors.phone}
                  </p>
                ) : (
                  form.phone.length > 0 &&
                  !isPhoneComplete({ ddd: form.ddd, local: form.phone }) && (
                    <p className="text-xs text-destructive">
                      Selecione um DDD válido e informe os 9 dígitos do número.
                    </p>
                  )
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pref-patrimony">Patrimônio (6 dígitos)</Label>
                <Input
                  id="pref-patrimony"
                  inputMode="numeric"
                  maxLength={6}
                  value={form.patrimony}
                  onChange={(e) => {
                    setForm({ ...form, patrimony: e.target.value.replace(/\D/g, "").slice(0, 6) });
                    setErrors((prev) => ({ ...prev, patrimony: undefined }));
                  }}
                  placeholder="Ex: 001234"
                  aria-invalid={!!errors.patrimony || undefined}
                  className={`font-mono tracking-widest ${errors.patrimony ? "border-destructive ring-2 ring-destructive/40" : ""}`}
                />
                {errors.patrimony && (
                  <p role="alert" className="text-xs text-destructive">
                    {errors.patrimony}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Alocação</Label>
              <RadioGroup
                value={form.location_unit}
                onValueChange={(v) => setForm({ ...form, location_unit: v as any })}
                className="flex gap-6"
              >
                <label className="flex items-center gap-2 cursor-pointer">
                  <RadioGroupItem value="vale" id="pref-vale" />
                  <span className="text-sm font-medium">Vale</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <RadioGroupItem value="sede" id="pref-sede" />
                  <span className="text-sm font-medium">Sede</span>
                </label>
              </RadioGroup>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              {(() => {
                const nameWords = form.full_name.trim().split(/\s+/).filter((w) => w.length >= 2);
                const nameInvalid = form.full_name.trim().length > 0 && nameWords.length < 2;
                const phoneHasInput = form.phone.length > 0;
                const phoneInvalid = phoneHasInput && !isPhoneComplete({ ddd: form.ddd, local: form.phone });
                const patrimonyInvalid = !!form.patrimony && !/^\d{6}$/.test(form.patrimony);
                const disabled = saving || nameInvalid || phoneInvalid || patrimonyInvalid;
                return (
                  <Button onClick={handleSave} disabled={disabled}>
                    {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                    Salvar alterações
                  </Button>
                );
              })()}
              <Button variant="outline" onClick={handleClear} disabled={saving}>
                <Trash2 className="h-4 w-4 mr-2" />
                Remover dados pré-preenchidos
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
