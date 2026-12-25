import { redirect } from 'react-router';

import { currentClubId } from '~/config/clubs';
import { getDiscCourseNames } from '~/config/courses';
import { queryRetrievalList } from './queryRetrievalList.server';
import { createSupabaseServerClient, isUserLoggedIn } from '~/models/utils';

/**
 * Everything the retrieval page renders.
 *
 * One gate, server-side rather than in the UI: the page carries owners' full
 * phone numbers. The list itself is every club's, since every admin has to
 * bring the disc to hand before its owner can have it.
 */
export async function loadRetrievalList(request: Request) {
  if (!(await isUserLoggedIn(request))) {
    throw redirect('/sign-in');
  }

  return {
    discs: await queryRetrievalList(createSupabaseServerClient(request)),
    // Whether this club files discs under a course, and so whether a card says
    // which shelf to look on.
    showCourse: getDiscCourseNames(currentClubId()).length > 0,
  };
}
