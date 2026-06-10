import { useState, useEffect } from 'react';

/**
 * Hook to persist state in localStorage
 */
export function usePersistedState<T>(key: string, initialValue: T) {
  // Get from local storage then parse stored json or return initialValue
  const [storedValue, setStoredValue] = useState<T>(() => {
    if (typeof window === 'undefined') {
      return initialValue;
    }
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      console.warn(`Error reading localStorage key "${key}":`, error);
      return initialValue;
    }
  });

  // Return a wrapped version of useState's setter function that
  // persists the new value to localStorage.
  const setValue = (value: T | ((val: T) => T)) => {
    try {
      // Allow value to be a function so we have same API as useState
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(key, JSON.stringify(valueToStore));
      }
    } catch (error) {
      console.warn(`Error setting localStorage key "${key}":`, error);
    }
  };

  return [storedValue, setValue] as const;
}

/**
 * Hook for form drafts with "Continue/Discard" logic
 */
import { supabase } from "@/integrations/supabase/client";

export function useFormDraft<T>(key: string, initialValue: T, userId?: string) {
  const [draft, setDraft] = useState<T | null>(null);
  const [hasChecked, setHasChecked] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Load from local storage on init
  useEffect(() => {
    const saved = localStorage.getItem(`draft_${key}`);
    if (saved) {
      try {
        setDraft(JSON.parse(saved));
      } catch (e) {
        console.error("Error parsing local draft", e);
      }
    }
    setHasChecked(true);
  }, [key]);

  const saveDraft = async (value: T, name: string = "Rascunho sem nome", draftId?: string) => {
    setIsSaving(true);
    setSaveError(null);
    try {
      // Local save
      localStorage.setItem(`draft_${key}`, JSON.stringify(value));
      setDraft(value);
      setLastSaved(new Date());

      // Remote save (Backend log and persistence)
      if (userId) {
        // Log attempt
        await supabase.from("ticket_draft_logs" as any).insert({
          user_id: userId,
          status: 'success',
          message: `Rascunho "${name}" salvo com sucesso.`
        });

        // Persist draft in DB
        const { error: dbError } = await supabase.from("ticket_drafts" as any).upsert({
          id: draftId,
          user_id: userId,
          name: name,
          data: value as any,
          last_modified: new Date().toISOString()
        }, { onConflict: 'id' });

        if (dbError) throw dbError;
      }
    } catch (e: any) {
      setSaveError("Erro ao salvar rascunho: " + e.message);
      if (userId) {
        await supabase.from("ticket_draft_logs" as any).insert({
          user_id: userId,
          status: 'error',
          message: `Falha ao salvar rascunho: ${e.message}`
        });
      }
    } finally {
      setTimeout(() => setIsSaving(false), 500);
    }
  };

  const discardDraft = (draftId?: string) => {
    localStorage.removeItem(`draft_${key}`);
    setDraft(null);
    setLastSaved(null);
    if (draftId) {
      supabase.from("ticket_drafts" as any).delete().eq("id", draftId);
    }
  };

  return { draft, saveDraft, discardDraft, hasChecked, isSaving, lastSaved, saveError };
}
