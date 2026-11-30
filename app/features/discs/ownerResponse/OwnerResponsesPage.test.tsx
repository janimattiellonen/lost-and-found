import { render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import { describe, expect, it } from 'vitest';

import { HandoverMethod } from '~/features/discs/handoverMethod';
import { OwnerChoice } from './ownerChoice';
import type { OwnerResponseSummary } from './ownerResponse';
import OwnerResponsesPage from './OwnerResponsesPage';

const response: OwnerResponseSummary = {
  id: 1,
  externalId: '06adc151-9f6e-48a4-9abf-23e455150c38',
  discRegisteredAt: '2026-07-04T00:00:00+00:00',
  discName: 'Stingray',
  discColour: 'Oranssi',
  discCourse: 'Oittaa',
  ownerName: 'Ville',
  ownerPhoneNumber: '+358501112222',
  choice: OwnerChoice.WantsItBack,
  handoverMethod: HandoverMethod.PickedUpFromHome,
  respondedAt: '2026-11-29T10:00:00+00:00',
  address: null,
  hasMoreDiscs: false,
};

/** The page inside a router, since its cards carry a form and a link. */
function renderPage(props: { responses: OwnerResponseSummary[]; showCourse: boolean }) {
  const Stub = createRoutesStub([
    {
      path: '/responses',
      Component: () => <OwnerResponsesPage messageCategoryId={null} {...props} />,
    },
  ]);

  render(<Stub initialEntries={['/responses']} />);
}

describe('OwnerResponsesPage', () => {
  it('names the course the disc was found on, for a club that files discs under one', async () => {
    renderPage({ responses: [response], showCourse: true });

    expect(await screen.findByText('Rata: Oittaa')).toBeTruthy();
  });

  it('leaves the course out for a club that records none', async () => {
    renderPage({ responses: [response], showCourse: false });

    await screen.findByText('Oranssi Stingray');
    expect(screen.queryByText(/^Rata:/)).toBeNull();
  });

  it('leaves the line out for a disc saved without a course', async () => {
    renderPage({ responses: [{ ...response, discCourse: null }], showCourse: true });

    await screen.findByText('Oranssi Stingray');
    expect(screen.queryByText(/^Rata:/)).toBeNull();
  });
});
