# Applications open comes from the setting

Status: accepted

Public pages decide whether to show the join form by reading the `registrationOpen` club setting, which they already load with the rest of the site data. They make no request of their own on page load. When the setting is off or missing, the join page shows a closed card with links to Instagram, Facebook and Contact.

This replaces the part of [ADR 0007](0007-applications-through-apps-script.md) where the join page still asks Apps Script.

## Consequences

- One helper, `applicationsOpen(settings)` in `src/lib/club/model.ts`, answers the question for the hero, the floating join button and the join form. Only an explicit `true` counts as open.
- The join page waits for the club data before it shows the form or the closed card, so an open club never flashes "closed".
- The server still refuses a submission when applications are closed. A refusal at submit time turns the form into the closed card.
- No new Google Sheets or Apps Script work: applications are moving to our own database.
- Opening and closing applications on a schedule is deferred. An admin flips the setting by hand.
