StudentID V23 — Refresh Button Toast Fix
========================================

The "Refresh Completed" notification is now triggered by clicking an actual
Refresh button, not by browser reload / Ctrl+R.

It is wired by delegated click handling to all visible controls whose id or
label identifies them as Refresh controls. It covers the current Refresh
buttons in:
- admin.html: Refresh data, announcements, colleges, activity
- student.html: Refresh announcements

The toast has an animated checkmark and remains visible for approximately
1.5 seconds. No toast appears on browser reload or normal page navigation.

No SQL changes.
