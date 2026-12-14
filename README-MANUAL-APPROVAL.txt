STUDENTID — MANUAL REGISTRATION APPROVAL (V14)

This update replaces automatic signup confirmation email with a manual administrator approval request.

REQUIRED ONE-TIME SUPABASE SETUP
1. Supabase Dashboard → Authentication → Sign In / Providers → Email.
2. Turn Confirm email OFF and save. This is required so signup returns a session without sending Supabase's automatic confirmation email.
3. Supabase Dashboard → SQL Editor → New query. Open and run STUDENTID-MANUAL-APPROVAL.sql once.

STUDENT FLOW
1. Admin first creates an invitation for the student's email and register number in the Admin Portal.
2. Student chooses First-time registration and uses that exact invited email.
3. After account creation, the app claims the invitation, marks the profile inactive, and signs the student out.
4. Student clicks “Send Confirmation Email to Admin”. Gmail opens a pre-filled email addressed to siddu06061@gmail.com. Student must click Send.
5. Student waits for the administrator's manual reply.

ADMIN FLOW
1. Review the request in Gmail.
2. In Admin Portal → Students, locate the student by register number and activate the record. The existing admin_set_student_status RPC is used by the Admin Portal.
3. Send the approval email manually to the student's registered email address.

SECURITY / LIMITATIONS
- The account is marked inactive in profiles until an administrator activates it. Student portal login checks this status and blocks inactive accounts.
- The Gmail compose window is not an automatic send; the student must press Send.
- The workflow requires an existing student invitation.
- Supabase Confirm email is OFF, so this is administrator approval, not proof that the student controls the email inbox. The administrator should verify the email address before activating the account.
- No service-role key or email API key is placed in frontend files.
