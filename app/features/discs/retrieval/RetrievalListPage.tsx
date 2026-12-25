import { useState } from 'react';
import { Form, useFetcher } from 'react-router';

import { MAX_RETRIEVALS_PER_POST } from './parseRetrievedIds';
import { retrievalErrandLabel, supersededRequestLabel } from './retrievalErrand';
import type { RetrievalListDisc } from './discRetrieval';
import { formatDate } from '~/utils';
import Button from '~/ui/Button';
import Checkbox from '~/ui/Checkbox';
import ContactLine from '~/ui/ContactLine';
import FormControlLabel from '~/ui/FormControlLabel';
import H2 from '~/ui/H2';
import Paper from '~/ui/Paper';

import type { JSX } from 'react';

type Props = {
  discs: RetrievalListDisc[];
  /**
   * Whether this club files discs under a course. Where it does, the discs sit
   * on the shelf by course, so the card names the course to search.
   */
  showCourse: boolean;
};

/**
 * The discs still to be fetched, read where they are kept.
 *
 * Cards rather than a table: this is read on a phone, standing in front of the
 * shelf, and the four things it carries are the four things that used to be
 * typed into a notepad app.
 *
 * The text says nothing about *where* the disc is. One club keeps its discs in
 * a koppi the admin drives to and the other on his own shelf, and a wording per
 * club would be a second place recording which -- `clubs.stores_discs_offsite`
 * is the first, and it is the one the owner-facing page reads.
 */
export default function RetrievalListPage({ discs, showCourse }: Props): JSX.Element {
  const [tickedIds, setTickedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [listedDiscs, setListedDiscs] = useState(discs);

  // Every reload brings a new list, and the ids of discs no longer on it are
  // dropped there and then: a disc marked fetched leaves the selection as it
  // leaves the list, and one put back on the list later is not still ticked.
  // Adjusted during render, as React's docs do for state that follows a prop,
  // rather than in an effect that would first draw a frame with a stale count.
  if (listedDiscs !== discs) {
    setListedDiscs(discs);
    setTickedIds(new Set(discs.filter((disc) => tickedIds.has(disc.externalId)).map((disc) => disc.externalId)));
  }

  const selectedDiscs = discs.filter((disc) => tickedIds.has(disc.externalId));

  const toggle = (externalId: string): void => {
    setTickedIds((ids) => {
      const next = new Set(ids);

      if (!next.delete(externalId)) {
        next.add(externalId);
      }

      return next;
    });
  };

  return (
    <div>
      <H2 className="mt-8 mb-2">Noutolista</H2>

      <p className="mb-6 max-w-2xl text-sm text-fg-body">
        Kiekot, joita ei ole vielä haettu: omistajien pyytämät sekä myyntiin tai lahjoitukseen menevät. Merkitse kiekko
        käsitellyksi, kun se on sinulla – kiekon palautus omistajalle merkitään erikseen kiekkolistalla.
      </p>

      {discs.length === 0 && <p className="text-fg-muted">Noutolistalla ei ole kiekkoja.</p>}

      {discs.map((disc) => (
        <RetrievalListItem
          key={disc.externalId}
          disc={disc}
          showCourse={showCourse}
          isSelected={tickedIds.has(disc.externalId)}
          onToggle={() => toggle(disc.externalId)}
        />
      ))}

      {selectedDiscs.length > 0 && (
        <SelectedRetrievalsBar selected={selectedDiscs} onClear={() => setTickedIds(new Set())} />
      )}
    </div>
  );
}

type ItemProps = {
  disc: RetrievalListDisc;
  showCourse: boolean;
  isSelected: boolean;
  onToggle: () => void;
};

function RetrievalListItem({ disc, showCourse, isSelected, onToggle }: ItemProps): JSX.Element {
  // What is to be done with this one: the method its owner asked for, that the
  // club is keeping it, or that the row cannot be read.
  const errand = retrievalErrandLabel(disc.errand);
  const { superseded } = disc;

  return (
    <Paper className="mb-4 max-w-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          {/* The name is the checkbox's label, so the whole line can be tapped
              rather than only the box -- this is ticked with a thumb. */}
          <FormControlLabel
            control={<Checkbox checked={isSelected} onChange={onToggle} />}
            label={
              <span className="font-bold">
                {disc.discColour} {disc.discName}
              </span>
            }
          />

          {/* Which shelf to look on, as on the answers page. Absent for a disc
              saved without a course. */}
          {showCourse && disc.discCourse && <span className="text-sm">Rata: {disc.discCourse}</span>}

          <span className="text-sm text-fg-body">{errand}</span>

          {/* The club has decided to keep a disc its owner had asked for. Both
              facts are true and they disagree, so the card says both rather
              than quietly showing the newer one: this is the line that tells
              the admin there is a message to send before the disc goes to the
              bring-and-buy table. */}
          {superseded !== null && (
            <span className="text-sm font-bold text-warning">{supersededRequestLabel(superseded)}</span>
          )}

          <ContactLine phoneNumber={disc.ownerPhoneNumber} name={disc.ownerName} />

          {/* The dates last and together, as on the answers page: the request
              date is what the card is read for -- one from three weeks ago is
              one to ask about -- and the day the disc was written down says how
              long it has been on the shelf. */}
          <span className="mt-2 text-xs text-fg-muted">
            Pyydetty {formatDate(disc.requestedAt)} · Kirjattu {formatDate(disc.addedAt)}
          </span>
        </div>

        {/* Confirmed, because it is the one thing on this page that changes
            anything and the button sits under a thumb. */}
        <Form
          method="post"
          onSubmit={(event) => {
            if (!window.confirm(`Merkitäänkö kiekko ${disc.discColour} ${disc.discName} käsitellyksi?`)) {
              event.preventDefault();
            }
          }}
        >
          <input type="hidden" name="externalId" value={disc.externalId} />
          <Button variant="contained" type="submit">
            Merkitse käsitellyksi
          </Button>
        </Form>
      </div>
    </Paper>
  );
}

type BarProps = {
  /** The ticked discs, in the order the list shows them. */
  selected: RetrievalListDisc[];
  onClear: () => void;
};

/**
 * Marks every ticked disc fetched at once, for the trip that brings back a
 * bagful.
 *
 * Pinned to the bottom of the screen rather than set above the list: the
 * ticking is done scrolling down the cards, and a bar at the top would be
 * off-screen by the time the last disc is ticked.
 *
 * There is no "select all", for the reason the disc list has none: the mark
 * cannot be undone from the page, and one tap that arms the whole list is the
 * mis-tap worth designing out. Ticking by hand is also why there is no small
 * cap here, as there is on the disc list: a slip marks one disc, not twenty.
 */
function SelectedRetrievalsBar({ selected, onClear }: BarProps): JSX.Element {
  // A fetcher rather than a page-wide navigation, so that the busy state is
  // this bar's own post and the reload after it -- not a card's button pressed
  // while discs are ticked. The ticked cards stay on screen until the list
  // comes back without them, and the bar goes when they do.
  const fetcher = useFetcher();
  const isBusy = fetcher.state !== 'idle';
  const tooMany = selected.length > MAX_RETRIEVALS_PER_POST;
  // Past one, Finnish puts the complement in the plural as well as the noun:
  // "1 kiekko käsitellyksi", but "5 kiekkoa käsitellyiksi".
  const [countLabel, handled] =
    selected.length === 1 ? ['1 kiekko', 'käsitellyksi'] : [`${selected.length} kiekkoa`, 'käsitellyiksi'];

  return (
    <div className="sticky bottom-0 flex max-w-2xl flex-wrap items-center gap-4 border-t border-line bg-surface py-4">
      <span aria-live="polite">{countLabel} valittu</span>

      {/* The same post as a card's own button, once per ticked disc, so there
          is one path to the action whether it is one disc or forty. */}
      <fetcher.Form
        method="post"
        onSubmit={(event) => {
          if (!window.confirm(`Merkitäänkö ${countLabel} ${handled}?`)) {
            event.preventDefault();
          }
        }}
      >
        {selected.map((disc) => (
          <input key={disc.externalId} type="hidden" name="externalId" value={disc.externalId} />
        ))}
        <Button variant="contained" type="submit" disabled={isBusy || tooMany}>
          {isBusy ? 'Käsitellään...' : 'Merkitse valitut käsitellyiksi'}
        </Button>
      </fetcher.Form>

      <Button variant="outlined" type="button" disabled={isBusy} onClick={onClear}>
        Tyhjennä valinta
      </Button>

      {/* Out of reach of any list this page has had, but said outright if it
          ever is, rather than left as a greyed-out button to puzzle over. */}
      {tooMany && (
        <span className="text-sm">
          Kerralla voi merkitä käsitellyiksi enintään {MAX_RETRIEVALS_PER_POST} kiekkoa – valitse pienempi joukko.
        </span>
      )}
    </div>
  );
}
