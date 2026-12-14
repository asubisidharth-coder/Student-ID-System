StudentID V35 - Password Help & Login Navigation

Changes:
1. Student "Forgot password?" opens an in-page dialog. It does not call Supabase password-reset email.
2. Dialog text: "To reset password, contact your StudentID Admin."
3. "Contact Admin via Gmail" opens Gmail compose addressed to siddu06061@gmail.com with subject:
   Password Reset/Forgot Password Request
4. Student login/registration page footer is centered and includes a back-to-home arrow.
5. Admin login page includes a centered Developer contact chip and a back-to-home arrow beside it.
6. Removed the redundant Home text button from the admin login form; the arrow provides the same route.
7. Existing Supabase sign-in, student registration, and admin authentication workflows remain unchanged.

Testing:
- Inline JavaScript syntax checked with Node.js.
- Confirmed student page no longer calls resetPasswordForEmail.
- ZIP integrity checked after packaging.

Note:
The Gmail button opens a compose draft only after the user clicks it. It does not send an email automatically.
