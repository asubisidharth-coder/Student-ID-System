STUDENTID V21 — ATTENDANCE MANAGEMENT UPGRADE

Based on StudentID V20. No database schema changes or SQL migration required.

Included:
- Attendance summary cards (total students, present today, absent today, attendance rate)
- Individual attendance recording retained
- Bulk attendance marking by department, course and year
- Bulk status selection and upsert for selected students
- Attendance history search and date/status/subject filters
- CSV export for filtered attendance history
- Individual student attendance summary and CSV export
- Responsive attendance layout

Database fields used are the existing attendance_records fields:
student_id, attendance_date, status, subject.
The existing unique constraint on (student_id, attendance_date, subject) is used for upsert.

Testing performed:
- Node JavaScript syntax check passed
- HTML parser check passed
- ZIP integrity check passed

Not yet verified:
- Browser-based end-to-end Supabase writes/reads
- Real student data behavior and CSV download in the user's browser

Run locally from v17work:
python -m http.server 3000
Then open http://localhost:3000/admin.html
