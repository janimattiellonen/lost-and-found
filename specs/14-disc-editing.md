# Disc detail editing

> Status: as-built (describes what exists today, not a wishlist)

## Purpose

Every other disc action writes one thing: a return, a disposal, a course. Nothing
lets an admin fix what was written down wrong in the first place — a mistyped
phone number, "Destoryer" for "Destroyer", a colour read off the wrong disc.
Until now the only repair was a `psql` session or the Supabase SQL editor against
the live database, which is a high-risk tool for a two-character typo.

This feature is one form holding every editable column of one disc, reached from
the disc list, so a correction costs a click rather than a hand-written `UPDATE`.
It is the one place for every column but the phone number, which the message
composer's phone editor (spec 06) can also correct, mid-message.

## Actors

- **Club admin** (signed in) — the only actor. Both the loader and the action
  check the session; there is no anonymous path in or out.
- No cron or import path uses this route. The Google Sheets sync writes the same
  columns independently (spec 09), which matters — see "Edge cases".

## User-facing behaviour

1. When an admin is signed in, every row of the disc list carries a pencil icon
   linking to that disc's edit page.
2. When the page opens, every field is filled in with what is stored, the owner's
   phone number in full (unlike the public list, which shows four digits).
3. When the admin changes a field and presses "Tallenna muutokset" (save
   changes), the disc is updated and the page says "Kiekon tiedot tallennettu."
   (the disc's details were saved) above the form.
4. When the admin types again after a save, the "tallennettu" note disappears:
   what is on screen is no longer what is stored, so the line would be a lie.
5. When a required field is empty or a value is impossible, nothing is written
   and the page comes back with a Finnish message under the offending field.
6. When the admin ticks "Palautettu omistajalle" (returned to its owner) and
   gives a date, the disc leaves the public list exactly as the list's own
   row action would have left it.
7. When the admin ticks "Myytävissä tai lahjoitettavissa" (available to be sold
   or donated) and gives a date, the disc leaves the public list and goes onto
   the retrieval list as a "kept by the club" errand — the same pair of writes
   the list's own disposal action makes.
8. When the admin unticks either box, the disc comes back to the public list and
   that box's date and method are cleared. This is the only way back: the list's
   row actions are one-way.
9. When the admin presses "Peru" (cancel), they return to the page that opened
   the form, with nothing written: the search they came from on "Kaikki kiekot"
   (all discs, spec 17), or else the disc list. This holds after a save too —
   the form stays on screen after "Tallenna muutokset", and "Peru" still leads
   back to where the admin started.
10. When the disc does not exist, or belongs to another club, the page answers
    404 rather than an empty form.

## Data

Every column below lives on `discs` and is written by this one form — and
`owner_phone_number` also by the message composer's phone editor (spec 06),
which writes that column and `updated_at` and nothing else. Nothing here is new:
the feature adds no migration.

The disc itself is addressed by `external_id`, the uuid every disc carries —
including one added through the web app, which has no Google Sheet row number to
be addressed by. It is the key every other admin disc action uses, and it is
never edited here.

| Column                          | Type             | Null? | Edited as                                                                  |
| ------------------------------- | ---------------- | ----- | -------------------------------------------------------------------------- |
| `disc_name`                     | text             | no    | one text field, required                                                   |
| `disc_colour`                   | text             | no    | one text field; empty is stored as `''`                                    |
| `disc_manufacturer`             | text             | yes   | text field; empty is stored as `NULL`                                      |
| `owner_name`                    | text             | yes   | text field; empty is stored as `NULL`                                      |
| `owner_phone_number`            | text             | yes   | text field, shown grouped; stored in E.164 form (spec 16); empty is `NULL` |
| `course`                        | text             | yes   | dropdown of this club's courses, the disc's own, plus "no course"          |
| `additional_info`               | text             | yes   | textarea; club-internal, never publicly shown                              |
| `is_returned_to_owner`          | boolean          | no    | checkbox                                                                   |
| `returned_to_owner_date`        | date (`y-MM-dd`) | yes   | date field, required while the checkbox is ticked                          |
| `return_method`                 | smallint         | yes   | dropdown: 0 `Postitettu`, 1 `Noudettu`, or none                            |
| `can_be_sold_or_donated`        | boolean          | no    | checkbox                                                                   |
| `can_be_sold_or_donated_date`   | date (`y-MM-dd`) | yes   | date field, required while the checkbox is ticked                          |
| `can_be_sold_or_donated_method` | smallint         | yes   | dropdown: 0 `Myydään`, 1 `Lahjoitetaan`, or none                           |
| `updated_at`                    | timestamptz      | yes   | not shown; set to now on every save                                        |

`disc_name` carries the plastic as well, joined the way the Google Sheet has
always written it — "Destroyer, Star". The form edits the joined string as one
field rather than splitting it, because the split is a convention of the text
parser (spec 02) and not something the column records.

The smallint values are stored in the database, so the numbers are part of the
contract; see `app/lib/methodEnum.ts`.

Columns deliberately **not** editable here: `external_id`, `internal_disc_id`,
`club_id`, `added_at`, `owner_link_token`, `archived_at`, `notified_at`, and the
two free-text `*_text` columns the Google Sheet filled in. The identity columns
are not an admin's to change; the `*_text` columns are imported history, left
untouched for the same reason the list's row actions leave them alone.

## Routes & entry points

| Route                     | Method(s) | Auth            | Purpose                                                                |
| ------------------------- | --------- | --------------- | ---------------------------------------------------------------------- |
| `/discs/:externalId/edit` | GET       | signed-in admin | The form, filled in from the disc; optional `returnTo` query parameter |
| `/discs/:externalId/edit` | POST      | signed-in admin | Validates and saves; re-renders with errors or a success note          |

The route is `/discs/…`, in the admin namespace beside `/discs/add` and
`/discs/batch`, and deliberately not `/disc/…`: `/disc/:token` is the public
owner link sent out in text messages (spec 05), and the two must not sit under
one prefix.

`returnTo` names the page "Peru" leads to — a path inside this app, such as
`/admin/discs?phone=0501234567`. The search page (spec 17) adds it to its edit
links; the disc list does not, because `/` is the default anyway. Both build
their links with `editDiscPath` in `app/features/discs/edit/returnTo.ts`, beside
the check that reads the value back. The search page is also how a returned or
released disc, which the disc list no longer shows, reaches this form. The loader
reads it from the request's address and hands it to the page. The form posts
back to its own address, query string included, so the value survives a save
or a rejected save without being carried in a hidden field.

## Rules & constraints

- **`returnTo` is accepted only as a path inside this app.** Without this check,
  a crafted link to the edit page would turn "Peru" into a jump to any site.
  The value must start with `/`, and is then resolved the way a browser would
  resolve it; it is kept only if it stays on this app. A prefix check alone is
  not enough: a browser reads `//host` and `/\host` as another site, and strips
  tabs and line breaks first, so `/<tab>/host` is one too. Anything refused —
  or nothing at all — becomes `/`. The check is one pure function,
  `safeReturnTo` in `app/features/discs/edit/returnTo.ts`, tested. The browser's history ("go
  back one page") is deliberately not used: an edit page opened in a new tab or
  from a pasted link has nothing to go back to, and going back would then leave
  the app or do nothing.
- **Auth.** `loadEditDiscPage` and `editDiscFromForm` each call `isUserLoggedIn`
  and redirect to `/sign-in` when it is false. Row level security (RLS) — the
  PostgreSQL feature deciding, row by row, whether a role may read or write it —
  is the second line: `anon` has no UPDATE on `discs`, so a forged POST writes
  nothing even if the route check were removed. See `docs/rls.md`.
- **Club scoping.** Both the SELECT and the UPDATE are filtered by
  `club_id = APP_CLUB_ID` (the environment variable naming the one club this
  deployment serves) as well as by `external_id`. Guessing another club's uuid
  reaches nothing.
- **Required.** `disc_name` must be non-empty after trimming: the public list is
  built around it and a blank row cannot be recognised by its owner.
- **Lengths.** 200 characters for every field except `additional_info`, which
  gets 500. Both live in `app/discFieldLimits.ts` and are read by the
  submission form and the composer's phone editor (spec 06) as well, so the
  writers of these columns cannot drift apart.
- **Course.** A course must be one the form offered: one of
  `getDiscCourseNames(APP_CLUB_ID)`, the one the disc is already filed under, or
  none at all. The submission form allows only the first of those, because a
  stray value there would become an extra option in the list page's course
  filter; the disc's own value is already in the table and so already in the
  filter, and refusing it would mean this page silently nulled the course of
  every disc filed under a course the club has since stopped collecting from —
  and of every Talin Tallaajat disc, since that club has no configured courses
  at all. The action re-reads the disc to learn its stored course before
  validating, which is the one read a save makes beyond the write.
- **A disc has one ending.** `is_returned_to_owner` and `can_be_sold_or_donated`
  may not both be ticked: a disc that went home was not also sold. The form
  refuses the pair with "Kiekko ei voi olla sekä palautettu että myytävissä tai
  lahjoitettavissa." Nothing in the schema enforces this and no earlier code
  did either — the rule is new with this form, on the grounds that the
  statistics page counts the two as separate endings and a disc in both columns
  is counted twice. The check lives only in `validateDiscEdit`.
- **A tick needs a date.** Ticking either box without a date is refused. Unticking
  clears that box's date and method in the same write, so a cleared disc carries
  no leftover "returned on" date.
- **A newly released disc goes on the retrieval list.** A save that ticks
  `can_be_sold_or_donated` on a disc that was not ticked before (the action reads
  the disc first, so it knows) calls `queryRequestDisposalRetrievals`, which is
  what the list's disposal action does. Only then: a disc released earlier has
  had its errand already, and once that errand is closed — fetched on the
  retrieval page, or released in hand with "Merkitse, ei noutolistalle" (mark,
  not onto the retrieval list; spec 03) — writing it again would open a new row
  and put a disc already in hand back on the list. Until 2026-12-25 every save
  that left the box ticked wrote it, so fixing a phone number on a fetched disc
  sent it back to the retrieval list. The two writes are not one transaction: when the errand
  fails the disc is still saved, and the message says so rather than reporting
  a failed save.
- **The phone number is format-checked** by `normalisePhoneNumber`
  (`app/phoneNumber.ts`, spec 16) and stored in E.164 form ("+358501112222"),
  or as exactly four digits — the anonymised tail the admin keeps for a closed
  disc.
  A number the rule refuses — "050 123 45?7", "(999)999-9999" — is not saved,
  and the field says "Anna puhelinnumero muodossa 050 123 4567 tai +46 70 123
  4567.". The number was once deliberately not checked, so that a messy
  imported row could still be saved here; the cleanup in spec 16 left no such
  rows, and for one fixed by hand the refusal is what guides the fix. The field opens on the number in its shown form (a four-digit tail as
  its digits), and saving it unchanged leaves it unchanged.

## Edge cases & known gaps

- Unticking "Palautettu omistajalle" puts the disc back on the public list but
  does not reopen its row in `disc_retrievals`, nor create one. A disc returned
  by mistake and un-returned here is simply listed again, with no errand
  attached.
- Unticking "Myytävissä tai lahjoitettavissa" does not close the errand that
  ticking it opened. The disc comes back to the public list still on the
  retrieval list, reading "Myyntiin tai lahjoitukseen" for a disc that is no
  longer for sale.

  This is left alone deliberately, and it is worth saying why, because the
  obvious fix does not exist. The state is **indistinguishable from one that is
  already correct**: a disposal errand is written with `retrieval_method` null
  (`queryRequestRetrievals`), so after the untick the row and the disc's flags
  are identical, column for column, to a disc whose owner answered "keep it"
  from their link before the club marked anything. Labelling that case
  `kept-by-club` is a deliberate, tested decision in `toListedErrand`, and spec
  05 documents it. No pure function can tell the two apart, because nothing in
  the table separates them. `requested_by` was the column that could have, and
  migration `20260904010000_owner_link_club_scope.sql` dropped it on purpose,
  naming `owner_response_id` as the provenance link that would replace it.

  So the two ways out are both somebody else's change: add that
  `owner_response_id` link (a migration, a query and spec 05), or close the
  errand on untick — which would break spec 05's rule that "a row is only ever
  created or updated, never withdrawn". Neither belongs on a disc-editing
  change. Anyone picking this up should start there rather than in
  `retrievalErrand.ts`.

- A row that already carries both `is_returned_to_owner` and
  `can_be_sold_or_donated` — which the schema permits, and which old sheet data
  or the sync could produce — cannot be saved here until the admin unticks one.
  The form is also the place to untick it, so the way out is at hand, but the
  message does not say so.
- A correction made here to a sheet-imported disc is safe from the importer that
  actually runs: `scripts/importPuskasoturitDiscs.ts` only inserts rows whose
  `internal_disc_id` it has not seen, and never updates or deletes (spec 09). It
  is not safe from `syncAllDiscs()`, the disabled sync action, which deletes the
  club's discs and reinserts them from the sheet — that discards every edit made
  here and mints new `external_id`s besides. Nothing in this form warns about
  it, and there is no "edited by hand" flag that would make a sync skip a row.
- There is no edit history: the previous value is gone. A save sets
  `updated_at`, which is the only trace — and this form and the composer's
  phone editor (spec 06) are the only disc writes that maintain that column, so
  it means "last edited by hand", not "last changed". A mis-edit is not
  recoverable from the app.
- Two admins editing one disc at the same time: the last save wins silently,
  with no version check.
- The course dropdown is not rendered at all when there is nothing to offer — a
  club with no configured courses holding a disc with no course. The form then
  writes `course: null`, which is what the disc already held, so nothing is
  lost; but the column cannot be given a value from this page in that case.

## Open questions

None.
