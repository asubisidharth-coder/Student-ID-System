StudentID V31 — Administrator Access Revocation

Changes
- Added a Remove admin access action beside every administrator except the currently signed-in administrator.
- The current administrator is labelled "You · Protected" and has no removal action.
- Added a confirmation prompt before revoking another administrator's access.
- Revocation preserves the Supabase Auth login account and existing profile data. It changes the StudentID profile role from admin to student and sets the ID status to inactive.
- The database function rejects unauthenticated/non-admin callers, self-removal, removal of the last administrator, and targets that are not currently admins.
- The database function uses the same transaction advisory lock as the existing promotion function so add/remove operations serialize around the five-admin limit.
- Administrator count refreshes after a successful action.

Database
The function public.admin_revoke_admin_access(uuid) has already been deployed to the configured Supabase project. It is executable by authenticated users only; the function itself checks public.is_admin() before making changes. Anonymous and PUBLIC execution are revoked.

Testing notes
- The project currently has one administrator. The last-admin guard therefore prevents a real removal until a second admin exists.
- Test the full UI after granting a second admin. The account being demoted is preserved and becomes an inactive student profile; it is not deleted from Supabase Authentication.
