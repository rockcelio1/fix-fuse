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
export function useFormDraft<T>(key: string, initialValue: T) {
  const [draft, setDraft] = useState<T | null>(null);
  const [hasChecked, setHasChecked] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem(`draft_${key}`);
    if (saved) {
      try {
        setDraft(JSON.parse(saved));
      } catch (e) {
        console.error("Error parsing draft", e);
      }
    }
    setHasChecked(true);
  }, [key]);

  const saveDraft = (value: T) => {
    setIsSaving(true);
    setSaveError(null);
    try {
      localStorage.setItem(`draft_${key}`, JSON.stringify(value));
      setDraft(value);
      setLastSaved(new Date());
    } catch (e) {
      setSaveError("Erro ao salvar rascunho localmente");
      console.error("Error saving draft", e);
    } finally {
      // Pequeno delay para o feedback visual não ser instantâneo demais
      setTimeout(() => setIsSaving(false), 500);
    }
  };

  const discardDraft = () => {
    localStorage.removeItem(`draft_${key}`);
    setDraft(null);
    setLastSaved(null);
  };

  return { draft, saveDraft, discardDraft, hasChecked, isSaving, lastSaved, saveError };
}
