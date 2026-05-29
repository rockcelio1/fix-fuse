-- Criar gatilho para atualizar o campo updated_at
CREATE TRIGGER tr_update_notification_preferences_updated_at
BEFORE UPDATE ON public.user_notification_preferences
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
