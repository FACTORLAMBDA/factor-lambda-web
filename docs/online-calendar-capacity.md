# Online Calendar Capacity

Install `database/online-calendar-capacity.sql` after the existing calendar closures
migration, then `database/calendar-shared-places.sql`, before deploying the matching API changes. Installed in production on
2026-12-14. Existing appointments and financial records are not modified.

- At most three active online bookings starting within each Madrid clock hour,
  shared across reprogramming and consultation services. For example, 08:00 and
  08:30 share one quota; 09:00 starts the next quota.
- Held and checkout-in-progress bookings count to prevent simultaneous payment
  attempts overselling capacity. Their existing expiration/release flow remains.
- Existing resource restrictions and reprogramming collision rules still apply.
- Manual and online entries each consume one of three simultaneous places for
  their duration. Two overlapping manual entries leave one public place available.
  A sweep across start/end boundaries blocks only intervals with three active
  entries, not the combined count of sequential work. Cancelled and archived
  entries do not consume places. Consultation resources share this capacity;
  reprogramming remains exclusive.
- Calendar closures block their configured intervals. Entries or closures whose
  title contains `Festivo`, `Festivos` or `Vacaciones` block every local day they
  touch, even when entered with a partial-day duration. Midnight end is exclusive.
- Staff manual additions are exempt from the online quota. Existing staff
  resource restrictions are unchanged. Existing held payments can still confirm
  after a later closure; no extra charges, refunds or cancellation are introduced.

`fl_online_calendar_rules` returns only anonymous intervals and hourly counts to
the server service role, never customer data. A database trigger independently
enforces the limit and blocks under a transaction advisory lock. The public API
fails closed if the rules cannot be read.

Tests: `node tests/online-calendar-capacity.cjs`,
`node tests/calendar-shared-places.cjs`, `node tests/online-calendar-availability.cjs`,
`node tests/direct-repro.cjs`.
