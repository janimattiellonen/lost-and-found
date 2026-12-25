import type { SupabaseClient } from '@supabase/supabase-js';

import { queryCompleteRetrievals } from './queryCompleteRetrievals.server';

/**
 * The other half of releasing a disc the admin already has in hand: nothing
 * goes on the retrieval list, and an errand already there for a disc the club
 * is keeping is closed as fetched. Reports what to tell the admin if that half
 * failed.
 *
 * Closed rather than merely not added, because an owner who gives a disc up on
 * the link puts it on the list at once: without the close, a disc released in
 * hand would still be waiting on `/retrieval` to be marked a second time. An
 * owner's request for the disc back stays open, so its amber line still says
 * there is a message to send.
 *
 * The counterpart of requestDisposalErrand, and shaped like it: null when the
 * write went through, or the sentence to show when it did not. The disc is
 * marked either way, so the sentence says only this half is missing.
 */
export async function completeDisposalErrand(supabase: SupabaseClient, externalId: string): Promise<string | null> {
  try {
    await queryCompleteRetrievals(supabase, { externalIds: [externalId], onlyKeptByClub: true });

    return null;
  } catch (error) {
    // The admin gets the sentence he can act on; the database's own words go to
    // the log rather than being dropped.
    console.error('Failed to close the disposal errand:', error);

    return 'Kiekko merkittiin, mutta sen poistaminen noutolistalta epäonnistui.';
  }
}
