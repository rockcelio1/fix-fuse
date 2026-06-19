import { useEffect, useState } from "react";
import {
  fetchUrgencyLevels,
  fetchBusinessHours,
  fetchSlaSettings,
  fetchHolidays,
  type UrgencyLevel,
  type BusinessHour,
  type SlaSettings,
} from "@/services/slaService";

export function useSlaConfig() {
  const [urgencies, setUrgencies] = useState<UrgencyLevel[]>([]);
  const [businessHours, setBusinessHours] = useState<BusinessHour[]>([]);
  const [holidays, setHolidays] = useState<string[]>([]);
  const [settings, setSettings] = useState<SlaSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = async () => {
    setLoading(true);
    setError(null);
    try {
      const [u, b, h, s] = await Promise.all([
        fetchUrgencyLevels(),
        fetchBusinessHours(),
        fetchHolidays(),
        fetchSlaSettings(),
      ]);
      setUrgencies(u);
      setBusinessHours(b);
      setHolidays(h);
      setSettings(s);
    } catch (e: any) {
      setError(e?.message ?? "Erro ao carregar configuração de SLA");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    reload();
  }, []);

  return { urgencies, businessHours, holidays, settings, loading, error, reload };
}
