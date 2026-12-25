import type { SupabaseClient } from '@supabase/supabase-js';

import { currentClubId } from '~/config/clubs';

/**
 * The numeric ids of the given discs that belong to this club, in no particular
 * order and with no row for an id this club does not have.
 *
 * Every write to disc_retrievals goes through here, one disc or a selection: a
 * disc_retrievals row is keyed on discs.id, and the lookup that resolves it is
 * also what scopes the write to APP_CLUB_ID. An id from another club drops out
 * here and gets no errand -- nor has one closed -- even with a valid uuid in
 * hand.
 *
 * Plural, with a single disc passed as a set of one: a batch marks up to
 * MAX_DISCS_PER_WRITE discs, and one round trip beats twenty.
 */
export async function queryDiscIdsByExternalIds(supabase: SupabaseClient, externalIds: string[]): Promise<number[]> {
  if (externalIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from('discs')
    .select('id')
    .in('external_id', externalIds)
    .eq('club_id', currentClubId());

  if (error) {
    throw new Error(`Kiekkojen haku epäonnistui: ${error.message}`);
  }

  return (data ?? []).map((row) => row.id as number);
}
