StudentID V34 – Student Login UI Makeover

Changes:
- Updated student login/registration card branding and responsive layout.
- Added show/hide password control.
- Added Supabase password reset request and recovery password update flow.
- Added clear validation messaging for common sign-in errors.
- Improved registration request success dialog wording.
- Preserved existing Supabase sign-in, student registration request RPC, approval, profile completion and dashboard flows.

Password recovery uses Supabase Auth resetPasswordForEmail and updateUser. Ensure the deployed StudentID URL is included in Supabase Authentication > URL Configuration > Redirect URLs. Email delivery for password reset depends on the Supabase Auth email provider configuration.
