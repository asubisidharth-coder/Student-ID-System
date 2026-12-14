StudentID V19 — Admin Portal UX Revamp

Based on the supplied StudentID V18 ZIP. Existing backend/database structure and existing admin actions are retained.

Changes:
- Renamed admin navigation labels for clearer everyday language.
- Renamed Student records to Student directory.
- Renamed Profile requests to Profile corrections.
- Renamed Invitations to Registration approvals and placed new student registration requests before optional invitations.
- Added live summary counts for pending, approved, rejected and total profile correction requests.
- Added Pending / Approved / Rejected / All filters and a search field.
- Reworked profile correction cards with student identity, register number, college, department/course, submission date, current value vs requested value, student reason, and clear approve/reject actions.
- Approved/rejected requests are read-only and show decision status and available decision date/note.
- Added responsive styles for narrow screens.

No SQL migration is included or required for these UI changes. Existing RPCs and tables are reused.

Testing performed: inline JavaScript syntax check and ZIP integrity check. Live Supabase rendering/actions still require browser testing.
