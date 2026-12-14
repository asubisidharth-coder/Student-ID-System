StudentID Admin Portal V7 - Support Inbox Improvements

This release is based on the supplied V6 project ZIP. Existing project files and backend schema are retained.

Support Inbox changes:
- Added a manual refresh button that reloads support ticket data only.
- Added total, open, and resolved/closed ticket counters.
- Added filters for all, open/in-progress, and resolved/closed tickets.
- Shows the student message and the saved administrator response as separate conversation entries.
- Resolved/closed tickets are read-only; administrators can explicitly reopen them.
- Added last-refreshed time and loading feedback.
- Keeps the existing support_tickets table and admin_reply field; no database migration is required.

Important limitation:
The current database stores one initial student message and one administrator reply per ticket. This UI presents those as a clear two-part conversation history. It does not create a multi-message chat thread.

Validation performed:
- Inline JavaScript syntax check passed.
- ZIP archive integrity check performed after packaging.
- No authenticated browser end-to-end test was performed in this environment.
