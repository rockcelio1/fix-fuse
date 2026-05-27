# Plan: Transition from SAML to Microsoft OAuth

## Database Changes
- Create `auth_provider_settings` table to store OAuth configuration status.
- Deactivate current SAML configuration in `sso_settings` to prevent conflicts.
- Add RLS policies and grants for the new table.

## Frontend - Authentication
- Create a new route `/auth/callback` to handle the OAuth redirect from Supabase.
- Implement domain validation in the callback: only `@facom.com.br` emails allowed.
- Handle automatic profile creation/update during the callback flow.
- Update the login page (`src/routes/login.tsx`) to use `signInWithOAuth` with the `azure` provider.

## Frontend - Admin Panel
- Replace the SAML SSO wizard with a new Microsoft OAuth configuration screen in `src/routes/admin.auth-sso.tsx`.
- Display step-by-step instructions for the administrator to configure the Azure provider in the Supabase Dashboard and Microsoft Entra ID.
- Show the current status of the OAuth integration (Active/Inactive) and the allowed domain.

## Technical Details
- Table `auth_provider_settings`:
    - `id` (UUID, PK)
    - `provider` (TEXT, e.g., 'azure')
    - `provider_type` (TEXT, 'oauth')
    - `domain` (TEXT, 'facom.com.br')
    - `status` (TEXT, 'active')
    - `active` (BOOLEAN, true)
    - `configured_at` (TIMESTAMP)
- OAuth Scopes: `email openid profile`.
- Domain enforcement: check `user.email.endsWith('@facom.com.br')`.
- Profile mapping: use Microsoft metadata (name/avatar) if available.
