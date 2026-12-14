StudentID V37 – Student Forgot Password Gmail Contact Fix

Change made:
- Student Portal Forgot password? now opens a StudentID Admin contact popup.
- Message: “To reset password, contact your StudentID Admin.”
- Contact StudentID Admin opens Gmail compose addressed to siddu06061@gmail.com.
- Subject: “Password Reset/Forgot Password Request”.
- No Supabase password-reset email is sent from this student Forgot password action.
- The student popup no longer displays the Admin-only “Change your Password in your Supabase Server” instruction.
- Admin Portal files are unchanged; its Supabase password assistance popup remains as before.

Validation:
- Student inline JavaScript syntax check passed.
- ZIP integrity check passed.
- Live browser/Gmail navigation and Supabase authentication should still be tested locally before deployment.
