import { beforeEach, describe, expect, it, vi } from 'vitest';

import { handleDisposalRequest } from '~/features/discs/disposal/handleDisposalRequest.server';
import { completeDisposalErrand } from '~/features/discs/retrieval/completeDisposalErrand.server';
import { requestDisposalErrand } from '~/features/discs/retrieval/requestDisposalErrand.server';

// Everything that would reach Supabase is replaced: local development shares the
// production database.
vi.mock('~/models/utils', () => ({
  createSupabaseServerClient: () => ({}),
  isUserLoggedIn: async () => true,
}));
vi.mock('~/models/discs.server', () => ({ markForDisposal: async () => 'updated' }));
vi.mock('~/features/discs/retrieval/completeDisposalErrand.server', () => ({
  completeDisposalErrand: vi.fn(async () => null),
}));
vi.mock('~/features/discs/retrieval/requestDisposalErrand.server', () => ({
  requestDisposalErrand: vi.fn(async () => null),
}));

const post = (body: Record<string, unknown>) =>
  handleDisposalRequest(
    new Request('http://localhost/discs/disposal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        externalId: '3f8a1c2e-5b6d-4a7f-9c0e-1d2b3a4c5d6e',
        canBeSoldOrDonatedDate: '2026-09-01',
        ...body,
      }),
    }),
  );

describe('handleDisposalRequest', () => {
  beforeEach(() => {
    vi.mocked(completeDisposalErrand).mockClear();
    vi.mocked(requestDisposalErrand).mockClear();
  });

  it('puts the disc on the retrieval list by default', async () => {
    const response = await post({});

    expect(response.status).toBe(200);
    expect(requestDisposalErrand).toHaveBeenCalledOnce();
    expect(completeDisposalErrand).not.toHaveBeenCalled();
  });

  it('closes the errand instead when the disc is already in hand', async () => {
    const response = await post({ alreadyInHand: true });

    expect(response.status).toBe(200);
    expect(completeDisposalErrand).toHaveBeenCalledOnce();
    expect(requestDisposalErrand).not.toHaveBeenCalled();
  });

  it('refuses an alreadyInHand that is not a boolean, writing nothing', async () => {
    const response = await post({ alreadyInHand: 'yes' });

    expect(response.status).toBe(422);
    expect(completeDisposalErrand).not.toHaveBeenCalled();
    expect(requestDisposalErrand).not.toHaveBeenCalled();
  });
});
