import type { SupabaseClient } from '@supabase/supabase-js';

import { queryDiscIdsByExternalIds } from './queryDiscIdsByExternalIds.server';

type Input = {
  externalIds: string[];
  /**
   * Close only rows that name no handover (`retrieval_method IS NULL`), the
   * rows of discs the club is keeping, and leave open any that name one: an
   * owner who asked for the disc back, or a method that cannot be read. Set
   * when a disc is released already in hand: there is nothing to fetch, but an
   * owner's request is still a message to send.
   */
  onlyKeptByClub?: boolean;
};

/**
 * Records that some of this club's discs are out of storage, which closes their
 * open rows (or, with `onlyKeptByClub`, those that name no handover) and takes
 * them off the list.
 *
 * Says nothing about the owners having them: the handover is the return mark on
 * the disc itself, and it can be days later.
 *
 * Plural because the retrieval page's bar marks a selection; a card's own
 * button and the disc list's in-hand release pass one id. A disc with no open
 * request is simply not among the rows updated rather than an error: it is off
 * the list either way, which is what was asked for — so a double tap, or a disc
 * marked from two tabs, does no harm.
 */
export async function queryCompleteRetrievals(
  supabase: SupabaseClient,
  { externalIds, onlyKeptByClub = false }: Input,
): Promise<void> {
  // Resolving the ids here is also what scopes the write to APP_CLUB_ID: an id
  // belonging to another club drops out and closes nothing.
  const discIds = await queryDiscIdsByExternalIds(supabase, externalIds);

  if (discIds.length === 0) {
    return;
  }

  const open = supabase
    .from('disc_retrievals')
    .update({ retrieved_at: new Date().toISOString() })
    .in('disc_id', discIds)
    .is('retrieved_at', null);

  const { error } = await (onlyKeptByClub ? open.is('retrieval_method', null) : open);

  if (error) {
    throw new Error(`Kiekkojen merkitseminen käsitellyiksi epäonnistui: ${error.message}`);
  }
}
