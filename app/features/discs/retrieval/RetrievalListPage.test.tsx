import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRoutesStub, useLoaderData } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { RetrievalListDisc } from './discRetrieval';
import { MAX_RETRIEVALS_PER_POST } from './parseRetrievedIds';
import RetrievalListPage from './RetrievalListPage';
import { RetrievalMethod } from './retrievalMethod';

/** One card's disc, told apart from the others by its number. */
function disc(index: number): RetrievalListDisc {
  return {
    externalId: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    discName: `Kiekko ${index}`,
    discColour: 'Oranssi',
    discCourse: 'Oittaa',
    addedAt: '2026-07-04',
    ownerName: 'Ville',
    ownerPhoneNumber: '+358501112222',
    errand: { kind: 'to-owner', method: RetrievalMethod.ByMail },
    superseded: null,
    requestedAt: '2026-11-29T10:00:00+00:00',
  };
}

type Route = {
  /** What the page's loader answers, on the first load and on every reload. */
  load: () => RetrievalListDisc[];
  /** What the page's action does with the ids one post carried. */
  act: (externalIds: string[]) => void | Promise<void>;
  /** Whether the club files discs under a course; off unless a test is about it. */
  showCourse?: boolean;
};

/** The page inside a router, behind the given loader and action. */
function renderRoute({ load, act, showCourse = false }: Route): void {
  const Stub = createRoutesStub([
    {
      path: '/retrieval',
      loader: () => ({ discs: load(), showCourse }),
      action: async ({ request }) => {
        await act((await request.formData()).getAll('externalId').map(String));

        return null;
      },
      Component: () => <RetrievalListPage {...useLoaderData<{ discs: RetrievalListDisc[]; showCourse: boolean }>()} />,
    },
  ]);

  render(<Stub initialEntries={['/retrieval']} />);
}

/**
 * The page behind a loader and an action that behave like the real ones: the
 * action closes the posted discs, and the reload after it leaves them out.
 * Returns every post the action received, as the list of ids it carried.
 */
function renderPage(discs: RetrievalListDisc[]): string[][] {
  let onList = discs;
  const posts: string[][] = [];

  renderRoute({
    load: () => onList,
    act: (externalIds) => {
      posts.push(externalIds);
      onList = onList.filter((listed) => !externalIds.includes(listed.externalId));
    },
  });

  return posts;
}

/** An action the test lets finish when it chooses, to look at the page meanwhile. */
function heldAction() {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });

  return { held, release };
}

const markSelected = () => screen.getByRole('button', { name: /^(Merkitse valitut käsitellyiksi|Käsitellään\.\.\.)$/ });
const cardButton = (index: number) => screen.getAllByRole('button', { name: 'Merkitse käsitellyksi' })[index];
const isTicked = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).checked;

describe('RetrievalListPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('names the course the disc was found on, for a club that files discs under one', async () => {
    renderRoute({ load: () => [disc(1)], act: () => {}, showCourse: true });

    expect(await screen.findByText('Rata: Oittaa')).toBeTruthy();
  });

  it('leaves the course out for a club that records none', async () => {
    renderRoute({ load: () => [disc(1)], act: () => {}, showCourse: false });

    await screen.findByText('Oranssi Kiekko 1');
    expect(screen.queryByText(/^Rata:/)).toBeNull();
  });

  it('leaves the line out for a disc saved without a course', async () => {
    renderRoute({ load: () => [{ ...disc(1), discCourse: null }], act: () => {}, showCourse: true });

    await screen.findByText('Oranssi Kiekko 1');
    expect(screen.queryByText(/^Rata:/)).toBeNull();
  });

  it('offers nothing to do with a selection until a disc is ticked', async () => {
    renderPage([disc(1), disc(2)]);

    await screen.findByText('Oranssi Kiekko 1');
    expect(screen.queryByText(/valittu$/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Merkitse valitut käsitellyiksi' })).toBeNull();
  });

  it('ticks a disc from its name, and counts what is ticked', async () => {
    renderPage([disc(1), disc(2), disc(3)]);

    fireEvent.click(await screen.findByText('Oranssi Kiekko 1'));
    expect(screen.getByText('1 kiekko valittu')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Oranssi Kiekko 3'));
    expect(screen.getByText('2 kiekkoa valittu')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Oranssi Kiekko 1'));
    expect(screen.getByText('1 kiekko valittu')).toBeTruthy();
  });

  it('clears the selection', async () => {
    renderPage([disc(1), disc(2)]);

    fireEvent.click(await screen.findByLabelText('Oranssi Kiekko 1'));
    fireEvent.click(screen.getByRole('button', { name: 'Tyhjennä valinta' }));

    expect(screen.queryByText(/valittu$/)).toBeNull();
    expect(isTicked('Oranssi Kiekko 1')).toBe(false);
  });

  it('marks every ticked disc fetched in one post, and they leave the list with the bar', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const posts = renderPage([disc(1), disc(2), disc(3)]);

    fireEvent.click(await screen.findByLabelText('Oranssi Kiekko 1'));
    fireEvent.click(screen.getByLabelText('Oranssi Kiekko 3'));
    fireEvent.click(markSelected());

    expect(confirm).toHaveBeenCalledWith('Merkitäänkö 2 kiekkoa käsitellyiksi?');
    await waitFor(() => expect(screen.queryByText('Oranssi Kiekko 1')).toBeNull());

    expect(posts).toEqual([[disc(1).externalId, disc(3).externalId]]);
    expect(screen.queryByText('Oranssi Kiekko 3')).toBeNull();
    expect(screen.getByText('Oranssi Kiekko 2')).toBeTruthy();
    expect(screen.queryByText(/valittu$/)).toBeNull();
  });

  it('posts nothing when the confirm is cancelled', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const posts = renderPage([disc(1), disc(2)]);

    fireEvent.click(await screen.findByLabelText('Oranssi Kiekko 1'));
    fireEvent.click(markSelected());

    expect(confirm).toHaveBeenCalledWith('Merkitäänkö 1 kiekko käsitellyksi?');

    // Long enough for a post that had been sent to have reached the action.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(posts).toEqual([]);
    expect(screen.getByText('1 kiekko valittu')).toBeTruthy();
  });

  it('is busy for its own post, not for a card marked on its own while discs are ticked', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    let action = heldAction();
    let onList = [disc(1), disc(2), disc(3)];

    renderRoute({
      load: () => onList,
      act: async (externalIds) => {
        await action.held;
        onList = onList.filter((listed) => !externalIds.includes(listed.externalId));
      },
    });

    fireEvent.click(await screen.findByLabelText('Oranssi Kiekko 3'));
    fireEvent.click(cardButton(0));

    // The card's post is in flight: the bar has nothing to wait for.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(markSelected().textContent).toBe('Merkitse valitut käsitellyiksi');
    expect((markSelected() as HTMLButtonElement).disabled).toBe(false);

    action.release();
    await waitFor(() => expect(screen.queryByText('Oranssi Kiekko 1')).toBeNull());

    action = heldAction();
    fireEvent.click(markSelected());

    await waitFor(() => expect(markSelected().textContent).toBe('Käsitellään...'));
    expect((markSelected() as HTMLButtonElement).disabled).toBe(true);

    action.release();
    await waitFor(() => expect(screen.queryByText('Oranssi Kiekko 3')).toBeNull());
  });

  it('drops a disc that left the list from the selection, and does not tick it again if it comes back', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    // What each load answers, in turn: another admin fetches disc 2, and then
    // it is put back on the list.
    const loads = [
      [disc(1), disc(2), disc(3)],
      [disc(1), disc(3)],
      [disc(1), disc(2), disc(3)],
    ];
    let load = 0;

    renderRoute({ load: () => loads[Math.min(load++, loads.length - 1)], act: () => {} });

    fireEvent.click(await screen.findByLabelText('Oranssi Kiekko 2'));
    fireEvent.click(screen.getByLabelText('Oranssi Kiekko 3'));
    expect(screen.getByText('2 kiekkoa valittu')).toBeTruthy();

    // Any post reloads the list; a card's own button is the plainest one.
    fireEvent.click(cardButton(0));
    await waitFor(() => expect(screen.queryByText('Oranssi Kiekko 2')).toBeNull());
    expect(screen.getByText('1 kiekko valittu')).toBeTruthy();

    fireEvent.click(cardButton(0));
    await screen.findByText('Oranssi Kiekko 2');

    expect(isTicked('Oranssi Kiekko 2')).toBe(false);
    expect(isTicked('Oranssi Kiekko 3')).toBe(true);
    expect(screen.getByText('1 kiekko valittu')).toBeTruthy();
  });

  it('withholds the mark from more discs than one post may close, and says why', async () => {
    const discs = Array.from({ length: MAX_RETRIEVALS_PER_POST + 1 }, (_, index) => disc(index + 1));
    renderPage(discs);

    await screen.findByText('Oranssi Kiekko 1');

    for (const listed of discs.slice(0, MAX_RETRIEVALS_PER_POST)) {
      fireEvent.click(screen.getByLabelText(`Oranssi ${listed.discName}`));
    }

    expect((markSelected() as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText(/enintään/)).toBeNull();

    fireEvent.click(screen.getByLabelText(`Oranssi Kiekko ${MAX_RETRIEVALS_PER_POST + 1}`));

    expect((markSelected() as HTMLButtonElement).disabled).toBe(true);
    expect(
      screen.getByText(
        `Kerralla voi merkitä käsitellyiksi enintään ${MAX_RETRIEVALS_PER_POST} kiekkoa – valitse pienempi joukko.`,
      ),
    ).toBeTruthy();
  });
});
