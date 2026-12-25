import { isExternalId } from '~/lib/api/validate';

/**
 * The most discs one post to the retrieval page's action may close.
 *
 * Not a guard against a mis-tap, unlike the disc list's batch cap: every disc
 * here is ticked by hand, so a slip marks one disc rather than a selection. It
 * bounds the request instead. The ids reach the database in the query string of
 * the lookup that resolves them, and a hundred of them come to under four
 * kilobytes, well short of the eight or so at which a server starts refusing the
 * request line.
 */
export const MAX_RETRIEVALS_PER_POST = 100;

/**
 * The discs a post to the retrieval page's action names, or why it cannot be
 * applied.
 *
 * One reading for both senders: a card's own button posts one `externalId`, and
 * the bar posts one per ticked disc. Nothing about a single disc is special, so
 * nothing here treats it as such.
 *
 * Deduplicated before the bound, so the bound counts discs rather than repeats.
 * It is checked here as well as in the bar, because the page is not the only
 * thing that can post to its action.
 */
export function parseRetrievedIds(formData: FormData): { externalIds: string[] } | { error: string } {
  const values = formData.getAll('externalId');

  if (values.length === 0 || !values.every(isExternalId)) {
    return { error: 'Virheellinen kiekon tunniste.' };
  }

  const externalIds = [...new Set(values)];

  if (externalIds.length > MAX_RETRIEVALS_PER_POST) {
    return { error: `Yhdellä kertaa voi merkitä enintään ${MAX_RETRIEVALS_PER_POST} kiekkoa.` };
  }

  return { externalIds };
}
