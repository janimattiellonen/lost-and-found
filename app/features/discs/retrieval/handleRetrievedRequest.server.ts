import { redirect } from 'react-router';

import { parseRetrievedIds } from './parseRetrievedIds';
import { queryCompleteRetrievals } from './queryCompleteRetrievals.server';
import { createSupabaseServerClient } from '~/models/utils';
import { isUserLoggedIn } from '~/models/utils';

/**
 * Takes discs off the retrieval list, from the forms on the page itself: one
 * disc from a card's own button, or every ticked one from the bar.
 *
 * A form post rather than a fetch to a resource route: the page has nothing to
 * do afterwards but show the shorter list, and a post to the page's own action
 * revalidates it -- and the count beside the menu item -- for free.
 */
export async function handleRetrievedRequest(request: Request, formData: FormData): Promise<Response | null> {
  if (!(await isUserLoggedIn(request))) {
    return redirect('/sign-in');
  }

  const parsed = parseRetrievedIds(formData);

  if ('error' in parsed) {
    return new Response(parsed.error, { status: 422 });
  }

  await queryCompleteRetrievals(createSupabaseServerClient(request), { externalIds: parsed.externalIds });

  // A disc that is no longer on the list is not worth an error page: it is off
  // it either way, which is what the admin asked for.
  return null;
}
