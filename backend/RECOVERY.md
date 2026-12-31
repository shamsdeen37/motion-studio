# EditMinute backend recovery checklist

This release requires no schema migration. This checklist does not create a backup.

Before rollout, record the last working backend commit and deployed configuration names.
Confirm the production database has a usable recovery point and record its UTC timestamp
and retention window. Check the separate music object store and index backup as well.
Keep credentials and backups outside Git.

For a code regression, revert the release commit and redeploy the previous backend
with the existing database. Check /api/health and /api/ready, then play a published
preview and check admin sign-in. Avoid restoring data for a code-only problem.

For suspected data loss, pause writes and preserve the current state. Restore to an
isolated database first. Disable outbound writes and cleanup jobs in the recovery app.
Check template counts by status, creator permissions, assignments, and music references.
Confirm a private draft stays private. Never run test/api.mjs against recovered data.
Record the recovery time and any gap in writes. Reconcile newer changes and get owner
approval before switching production. Retain the original until verification is complete.
