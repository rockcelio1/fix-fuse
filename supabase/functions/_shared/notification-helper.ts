import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendEmail } from "./smtp-helper.ts";

export async function notifyUser({
  user_id,
  type,
  title,
  content,
  related_id,
  email_options,
  supabaseClient
}: {
  user_id: string;
  type: string;
  title: string;
  content: string;
  related_id?: string;
  email_options?: any;
  supabaseClient: any;
}) {
  console.log(`[notification-helper] Processing notification for user ${user_id}, type ${type}`);

  // 1. Get user preferences
  const { data: pref } = await supabaseClient
    .from('user_notification_preferences')
    .select('email_enabled, in_app_enabled')
    .eq('user_id', user_id)
    .eq('notification_type_id', type)
    .single();

  const emailEnabled = pref ? pref.email_enabled : true;
  const inAppEnabled = pref ? pref.in_app_enabled : true;

  // 2. Handle In-app
  if (inAppEnabled) {
    console.log(`[notification-helper] Creating in-app notification for user ${user_id}`);
    const { error: inAppError } = await supabaseClient.from('in_app_notifications').insert({
      user_id,
      title,
      content,
      type_id: type,
      related_id
    });
    if (inAppError) console.error('[notification-helper] Error creating in-app notification:', inAppError);
  } else {
    console.log(`[notification-helper] In-app notification disabled for user ${user_id}, type ${type}`);
  }

  // 3. Handle Email
  if (emailEnabled && email_options) {
    console.log(`[notification-helper] Enqueueing email for user ${user_id}`);
    await sendEmail({
      ...email_options,
      related_user_id: user_id,
      related_ticket_id: related_id,
      supabaseClient
    });
  } else if (!emailEnabled) {
    console.log(`[notification-helper] Email disabled for user ${user_id}, type ${type}`);
    
    // Log that email was skipped due to preference
    if (email_options) {
      await supabaseClient.from('email_send_logs').insert({
        recipient_email: email_options.to,
        email_to: email_options.to,
        subject: email_options.subject,
        template_name: email_options.template_name || type,
        status: 'skipped',
        context: 'preference_disabled',
        provider: 'lovable_emails',
        related_user_id: user_id,
        related_ticket_id: related_id,
        error_message: 'E-mail desabilitado nas preferências do usuário'
      });
    }
  }
}
