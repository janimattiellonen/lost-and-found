# Batch operations

> Status: as-built (describes what exists today, not a wishlist)

## Purpose

An admin clearing out the club's disc bin marks a dozen discs the same way at once
instead of opening a form per row. Discs are ticked in the disc list, one action is
picked from a dropdown above the table, and it is applied to the whole selection in a
single request.

## Actors

- **Club admin** (signed in). The select column and the external ids the selection is
  keyed on are only sent to a signed-in visitor.

## User-facing behaviour

1. When an admin is signed in, the disc table grows a leading checkbox column
   (`app/features/discs/list/DiscTable.tsx`); ticking rows reveals the action bar
   `SelectedDiscsActions.tsx`, which reads "N kiekkoa valittu" (N discs selected).
2. When rows are ticked, the header cell becomes a single checked box,
   "Poista kaikkien kiekkojen valinta" (clear all selection). There is deliberately **no
   select-all**; the one shortcut is the next item.
3. When the admin presses "Valitse uusimmat" (select the newest), above the table, the
   selection is replaced by the newest discs that have a phone number — the ones to text
   after an evening of adding discs. "Newest" means every disc whose `added_at` (the date
   the disc was logged into the list, stamped when it is added through the web app and
   copied from the sheet for synced ones) falls on the same day as the most recently added
   disc in the whole list; of those, only the ones shown and with an owner phone number
   are ticked. The button is disabled when no such disc exists — when the newest day's
   discs all lack a number, or a filter hides them all, it does not reach back to an
   earlier day.
4. When the admin picks an action and presses "Suorita" (run), `window.confirm` states
   what will happen and to how many — e.g. "Poistetaanko 12 kiekkoa? Poistoa ei voi
   peruuttaa." (delete 12 discs? the deletion cannot be undone). A mark names what the
   discs become in the number that agrees with the count: singular for one disc,
   plural for any other count — "Merkitäänkö 1 kiekko myytäväksi?" but "Merkitäänkö 12
   kiekkoa myytäviksi?" (mark 12 discs for sale?). The report afterwards follows the same
   rule. Until 2026-12-25 both kept the singular after every count.
5. When the write returns, the bar reports it — "Poistettiin 12 kiekkoa." — the ticks
   clear and the list reloads. The report survives one more render with an empty
   selection so it does not vanish with the ticks.
   - When a disposal's discs were marked but their retrieval errands were not, the same
     report carries both sentences and turns amber: "Merkittiin myytäviksi 50 kiekkoa.
     Kiekot merkittiin, mutta noutolistalle lisääminen epäonnistui." The ticks still clear
     and the list still reloads, because the write did go through — pressing the action
     again is not the fix, and the notice deliberately sits where the plain report sits
     rather than beside the buttons.
6. When fewer discs were reached than asked for, the report names the shortfall:
   "Poistettiin 10 kiekkoa. 2 kiekkoa jäi käsittelemättä – kiekkoja ei löytynyt tai niitä
   ei voitu muuttaa." (2 discs were left out — not found, or could not be changed). A
   single disc left out is named in the singular: "1 kiekko jäi käsittelemättä – kiekkoa
   ei löytynyt tai sitä ei voitu muuttaa."
7. When more than 20 discs are ticked, the write actions leave the dropdown and a note
   explains why: "Merkintä ja poisto koskevat enintään 20 kiekkoa kerralla – valitse
   pienempi joukko." The selection itself is not capped.
8. When some ticked discs have no phone number, "Lähetä sms N henkilölle" (send SMS to N
   people) counts only those that do, and a note says how many fall outside the message.

## The five batch actions

`app/features/discs/batch/batchAction.ts` holds one row per action — label, confirm
wording, past-tense wording, and what it writes — so the three tenses cannot drift apart
and the smallint mapping is declared once.

| Action           | Dropdown label                        | Writes                                                     |
| ---------------- | ------------------------------------- | ---------------------------------------------------------- |
| `returnByMail`   | "Merkitse palautetuiksi (postitettu)" | return columns, `ReturnMethod.ByMail`                      |
| `returnPickedUp` | "Merkitse palautetuiksi (noudettu)"   | return columns, `ReturnMethod.PickedUp`                    |
| `sell`           | "Merkitse myytäviksi"                 | disposal columns, `DisposalMethod.Sold`                    |
| `donate`         | "Merkitse lahjoitettaviksi"           | disposal columns, `DisposalMethod.Donated`                 |
| `delete`         | "Poista"                              | nothing — hard delete, and the only action needing no date |

Dropdown order is `['message', returnByMail, returnPickedUp, sell, donate, delete]`.

**`message` is not a batch action.** It is a sixth dropdown entry that navigates to
`/message/send-batch?ids=…` — a walk through the owners one at a time. `isBatchAction`
rejects it, along with the pre-method names `'return'` and `'disposal'`.

Neither batch mark asks for a method in a second step: the action name already carries it.
The single-disc forms still ask, because there the method may be left unanswered.

## Data

No tables of its own. It writes exactly the columns the single-disc marks write, through
the shared `returnPatch` / `disposalPatch` helpers in `app/models/discs.server.ts`:
`is_returned_to_owner` + date + `return_method`, or `can_be_sold_or_donated` + date +
`can_be_sold_or_donated_method`. `deleteDiscs` is a hard delete.

## Routes & entry points

| Route          | Method(s) | Auth  | Purpose                                                                   |
| -------------- | --------- | ----- | ------------------------------------------------------------------------- |
| `/discs/batch` | POST JSON | admin | `{action, externalIds[], date?}` → `{affected: number, warning?: string}` |

Client: `runBatchAction.ts` posts it; `useBatchAction.ts` owns the confirm → request →
report state machine; `SelectedDiscsActions.tsx` renders the bar.

## Rules & constraints

- `requireAdminJson` first: POST only (405), signed in (401), parseable JSON (400).
- `action` must be one of the five (`isBatchAction`) else 422 "Tuntematon toimenpide."
- `externalIds` must be a non-empty array of valid uuids (`isExternalId` on every element)
  else 422 "Virheellinen kiekkojen tunnistelista."
- The array is **deduplicated** (`new Set`) before the size check and before the write, so
  the reported count stands for discs, not for repeated ids.
- `MAX_DISCS_PER_WRITE = 20`, checked _after_ dedup: 422 "Yhdellä kertaa voi käsitellä
  enintään 20 kiekkoa." Enforced twice — the dropdown withholds the actions, and the route
  refuses regardless, since the list is not the only thing that can post.
- The cap is on the write, not on the selection or on messaging, which writes nothing.
- `date` is required for the four marks (`isIsoDate`, so `2026-02-30` is rejected), and is
  omitted for `delete`. It is today's date taken from the **browser**, because the server
  runs in UTC.
- Messaging has its own separate bound: the ids ride in the query string, and
  `MAX_HREF_LENGTH = 6000` guards against a 431 before app code runs. With the 20-disc cap
  this is a backstop.
- Every model call is scoped to `APP_CLUB_ID` (`.eq('club_id', clubId)`), so an id from
  another club is simply not among the rows affected.
- `runBatchAction` treats a 200 without a numeric `affected` as an error: the route reports
  a count on every success path. An optional `warning` beside it means the discs were
  written and something after that was not; anything else in the body is ignored.
- `handleRun` re-checks that the chosen action is still in the dropdown — one more tick can
  push the selection past the cap between choosing and pressing.
- "Valitse uusimmat" is the one selection shortcut, and it is not a select-all in disguise.
  Select-all was dropped because one click arming an irreversible write on the whole list
  is the mis-click worth designing out. This button ticks one day's discs with a number,
  which is the set an admin texts after adding a batch — and messaging writes nothing. The
  writes behind it still sit behind the 20-disc cap and the `window.confirm`.
- The newest day and the discs ticked come from two different lists, in
  `app/features/discs/list/newestDiscs.ts`. `latestAddedDay` finds the day over the whole
  loaded list, before the disc-name, phone-number and course filters above the table
  (`DiscListPage` computes it and hands it to `DiscTable`), because the request defines new
  as "the latest added discs", and the newest day _of a filtered list_ can be weeks old.
  `newestDiscIdsWithPhoneNumber` then picks that day's discs from the rows the table is
  showing — after the filters. That matches how the bar counts a selection (only what is on
  screen), so the button can never tick a disc that is hidden.
  The day is the first ten characters of `added_at` (`y-MM-dd`), compared as text. A disc
  with no `added_at` is never "newest", and neither is one dated after the browser's today:
  the sheet sync stores whatever date was typed. Without that bound, one disc mistyped into
  a future year would be the newest for ever and the button would tick only it.
- It **replaces** the selection rather than adding to it, so the count in the bar is the
  count of discs it found, not that plus whatever was ticked before.

## Partial failure

Each action is a single Supabase statement (`.update(...).in('external_id', ids)` or
`.delete().in(...)`), so the write itself either raises — 500, nothing reported as done — or
succeeds and returns the rows it touched. There is no partial write to report.

The one action with a second half is a disposal, which also writes the retrieval errands
(spec 03). Those are not in the same transaction, so that half can fail on its own: the
route answers 200 with the count **and** a `warning`, never a 500, since a 500 would say
nothing happened when fifty discs were marked. Nothing was marked (`affected === 0`) means
there is nothing to fetch either, so the errand write is skipped and no warning is
composed — the shortfall the report already names is the whole story.

`updateDiscs` / `deleteDiscs` return `data?.length ?? 0`. A shortfall means some ids did
not resolve (unknown, another club's, already deleted) **or** RLS filtered the update out;
the batch path deliberately does not tell those apart, unlike the single-disc `updateDisc`
which re-selects to distinguish `not-found` from `not-permitted`. `batchActionOutcome`
reports the shortfall without calling it an error.

## Edge cases & known gaps

- A shortfall is unattributed: the admin is told two discs were missed, never which two.
- No batch course change and no batch "Lisää noutolistalle" (add to the retrieval list) —
  those are single-disc only. Marking discs _fetched_ several at a time is done on
  `/retrieval` itself, with a selection and a bound of its own (spec 03). A batch
  "myytäväksi tai lahjoitettavaksi" does put every disc it marks on the retrieval
  list — `handleBatchRequest` calls `queryRequestDisposalRetrievals` with the selection
  once the mark is done (spec 03), so marking fifty discs released adds fifty errands. It
  runs after the mark and is not part of its transaction: if it throws, the discs are marked
  and the errands are not. That is answered as a **200 carrying both facts** — the count and
  a `warning` — not as a 500, because a 500 would throw the count away and tell the admin
  nothing happened, which is the one reading that is wrong. `batchActionNotice` puts the two
  sentences in that order ("Merkittiin myytäviksi 50 kiekkoa. Kiekot merkittiin, mutta
  noutolistalle lisääminen epäonnistui."), the ticks clear and the list reloads as they do
  after any write, and the line is amber where a plain report is not. Trying again is not
  the fix — the discs are already marked — so the notice sits where the "done" one does,
  not beside the buttons.
- Rows without an `externalId` (anonymous loader payload) cannot be selected
  (`enableRowSelection`), and `getRowId` falls back to `row-<id>` for them.
- The dedup means posting the same id 25 times is accepted, not rejected as oversized.
- `batchAction.test.ts` pins the smallint mapping against the _labels_ rather than the
  numbers, because nothing in the UI shows the stored number — an inverted sell/donate or
  posted/collected mapping would otherwise be invisible. It also asserts that `delete` is
  the only action with no mark.
- Nothing tests `handleBatchRequest.server.ts` itself; the validation branches (dedup, cap,
  missing date) are covered only by reading.
- The confirmation names no discs — the selection is behind the dialog on screen.
- With a filter on, the button ticks only the newest day's discs that the filter lets
  through, and is disabled when it lets none through. A club with several courses that
  filters to a course whose last batch was a day or more before the newest disc elsewhere
  cannot use the button to tick that batch; it has to be ticked by hand.
- "Newest" is a calendar day, not a session of adding: discs added in the morning and more
  added in the evening of the same day are all newest together.
- That day is the **server's**, in UTC: `createDiscs` stamps `added_at` with
  `format(new Date(), 'y-MM-dd')` on a server running in UTC. A disc added in Finland
  between midnight and 02:00 or 03:00 local time is filed under the previous day, so the
  boundary between two batches falls at UTC midnight, not at Finnish midnight. This predates
  the button; it only becomes visible through it.

## Open questions

None.
