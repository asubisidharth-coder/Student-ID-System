StudentID V36 – Login result popups and Admin login polish

Student Portal:
- Successful password login shows animated green check popup: Student Login Successful!
- Invalid credentials show animated red X popup and the requested guidance.
- Forgot password opens an information popup: “Change your Password in your Supabase Server.” Okay closes it. No password reset email is requested or sent by this UI.

Admin Portal:
- Successful admin login and role verification shows animated green check popup: Admin Login Successful!
- Invalid credentials / rejected admin access show animated red X popup.
- Forgot password opens the same Supabase-server instruction popup with green Okay button.
- Added password visibility toggle, protected-access badge, clearer security note, responsive spacing, loading state and friendlier errors.
- Existing Supabase sign-in and administrator role checks are preserved.

Testing note: Static syntax and archive checks do not replace testing against the live Supabase project in a browser.
