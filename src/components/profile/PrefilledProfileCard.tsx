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
import { DDDSelect } from "@/components/forms/DDDSelect";
import { isValidDDD, BR_DDDS } from "@/lib/br-ddd";

function formatLocalPhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 9);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

function extractPhoneParts(stored?: string | null): { ddd: string; local: string } {
  if (!stored) return { ddd: "", local: "" };
  const digits = stored.replace(/\D/g, "");
  if (digits.length < 10) return { ddd: "", local: formatLocalPhone(digits) };
  // Últimos 9 dígitos = número local; antes deles = DDD
  const local = digits.slice(-9);
  const ddd = digits.slice(-11, -9);
  return { ddd: BR_DDDS.includes(ddd) ? ddd : "", local: formatLocalPhone(local) };
}

export function PrefilledProfileCard() {
  const { user } = useCurrentUser();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
        const parts = extractPhoneParts(p.phone);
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

  const validate = () => {
    if (form.full_name.trim()) {
      const words = form.full_name.trim().split(/\s+/).filter((w) => w.length >= 2);
      if (words.length < 2) {
        toast.error("Erro na validação", {
          description: "Informe pelo menos nome e sobrenome."
        });
        return false;
      }
    }
    if (form.phone) {
      if (!isValidDDD(form.ddd)) {
        toast.error("Erro na validação", { description: "Selecione um DDD válido do Brasil." });
        return false;
      }
      if (!/^\d{5}-\d{4}$/.test(form.phone)) {
        toast.error("Erro na validação", {
          description: "Telefone deve estar no padrão xxxxx-xxxx.",
        });
        return false;
      }
    }
    if (form.patrimony && !/^\d{6}$/.test(form.patrimony)) {
      toast.error("Erro na validação", {
        description: "Patrimônio precisa ter exatamente 6 algarismos."
      });
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (!user?.id || !validate()) return;
    setSaving(true);
    const payload: any = {
      full_name: form.full_name || null,
      job_title: form.job_title || null,
      phone: form.phone ? `(${form.ddd}) ${form.phone}` : null,
      patrimony: form.patrimony || null,
      location_unit: form.location_unit || null,
    };
    
    try {
      const { error } = await supabase.from("profiles").update(payload).eq("id", user.id);
      
      if (error) {
        // Log de erro no banco para auditoria
        await supabase.rpc('log_profile_error', {
          p_user_id: user.id,
          p_error: error.message,
          p_payload: payload
        });
        
        handleError(error, { 
          context: "profile.update_prefilled",
          fallbackMessage: "Erro, dados não foram salvos." 
        });
        return;
      }
      
      toast.success("Dados salvos com sucesso!", {
        description: "Suas informações foram atualizadas e serão usadas nos novos chamados."
      });
    } catch (err) {
      handleError(err, { 
        context: "profile.update_prefilled_exception",
        fallbackMessage: "Erro inesperado ao salvar os dados." 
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
                <Label>Nome completo</Label>
                <Input
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  placeholder="Ex: Maria Silva"
                />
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
                <div className="flex items-stretch rounded-md border bg-transparent overflow-hidden">
                  <span className="px-2 py-2 text-sm font-semibold bg-muted/60 text-muted-foreground border-r select-none flex items-center">
                    (
                  </span>
                  <DDDSelect
                    value={form.ddd}
                    onChange={(d) => setForm({ ...form, ddd: d })}
                    ariaLabel="Selecionar DDD"
                  />
                  <span className="px-2 py-2 text-sm font-semibold bg-muted/60 text-muted-foreground border-r select-none flex items-center">
                    )
                  </span>
                  <input
                    inputMode="numeric"
                    placeholder="xxxxx-xxxx"
                    maxLength={10}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: formatLocalPhone(e.target.value) })}
                    className="flex-1 bg-transparent px-3 py-2 text-sm outline-none"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Patrimônio (6 dígitos)</Label>
                <Input
                  inputMode="numeric"
                  maxLength={6}
                  value={form.patrimony}
                  onChange={(e) =>
                    setForm({ ...form, patrimony: e.target.value.replace(/\D/g, "").slice(0, 6) })
                  }
                  placeholder="Ex: 001234"
                  className="font-mono tracking-widest"
                />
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
              <Button onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                Salvar alterações
              </Button>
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
