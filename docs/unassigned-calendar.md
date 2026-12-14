# Unassigned Private Calendar

`unassigned` is an internal calendar resource available only through the existing
authenticated staff calendar API. It is not a public appointment type.

Staff can manually create overlapping entries without a professional, mechanic
or customer name. Title, start and end remain required. New entries opened from
the all-workshop view default to this resource; existing appointments are kept.

Install `database/unassigned-calendar.sql` before deploying the matching panel and
API. It extends only the resource allowlist in the existing save function and
does not replace its authorization, audit, revision or payment preservation.
Installed in production on 2026-12-14.

The website's existing availability and capacity rules are unchanged by this
feature. Internal entries continue to consume places under those rules.

Tests: `node tests/unassigned-calendar.cjs` and
`node tests/private-calendar-browser.cjs` (mock browser data at 320/390/1440px).
