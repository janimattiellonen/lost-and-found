import type { SupabaseClient } from '@supabase/supabase-js';

import { queryDiscIdsByExternalIds } from './queryDiscIdsByExternalIds.server';

/**
 * Records that some of this club's discs are out of storage, which closes their
 * open requests and takes them off the list.
 *
 * Says nothing about the owners having them: the handover is the return mark on
 * the disc itself, and it can be days later.
 *
 * Plural because the page's bar marks a selection; a card's own button passes
 * one id. A disc with no open request is simply not among the rows updated
 * rather than an error: it is off the list either way, which is what was asked
 * for — so a double tap, or a disc marked from two tabs, does no harm.
 */
export async function queryCompleteRetrievals(supabase: SupabaseClient, externalIds: string[]): Promise<void> {
  // Resolving the ids here is also what scopes the write to APP_CLUB_ID: an id
  // belonging to another club drops out and closes nothing.
  const discIds = await queryDiscIdsByExternalIds(supabase, externalIds);

  if (discIds.length === 0) {
    return;
  }

  const { error } = await supabase
    .from('disc_retrievals')
    .update({ retrieved_at: new Date().toISOString() })
    .in('disc_id', discIds)
    .is('retrieved_at', null);

  if (error) {
    throw new Error(`Kiekkojen merkitseminen käsitellyiksi epäonnistui: ${error.message}`);
  }
}
