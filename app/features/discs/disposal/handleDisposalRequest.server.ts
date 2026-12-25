import { markRefusal, requireAdminJson } from '~/lib/api/resourceRoute.server';
import { isExternalId, isIsoDate } from '~/lib/api/validate';
import { isDisposalMethod } from '~/discMethods';
import { completeDisposalErrand } from '~/features/discs/retrieval/completeDisposalErrand.server';
import { requestDisposalErrand } from '~/features/discs/retrieval/requestDisposalErrand.server';
import { markForDisposal } from '~/models/discs.server';
import { createSupabaseServerClient } from '~/models/utils';

/** Authorises, validates and applies a disposal posted to /discs/disposal. */
export async function handleDisposalRequest(request: Request): Promise<Response> {
  const gate = await requireAdminJson(request);

  if ('response' in gate) {
    return gate.response;
  }

  const { externalId, canBeSoldOrDonatedDate, canBeSoldOrDonatedMethod, alreadyInHand } = (gate.body ?? {}) as Record<
    string,
    unknown
  >;

  if (!isExternalId(externalId)) {
    return Response.json({ error: 'Virheellinen kiekon tunniste.' }, { status: 422 });
  }

  if (!isIsoDate(canBeSoldOrDonatedDate)) {
    return Response.json({ error: 'Virheellinen päivämäärä.' }, { status: 422 });
  }

  // The method is optional: the radio group can be left empty or cleared.
  if (canBeSoldOrDonatedMethod != null && !isDisposalMethod(canBeSoldOrDonatedMethod)) {
    return Response.json({ error: 'Virheellinen tapa.' }, { status: 422 });
  }

  // Optional: absent is the ordinary "Merkitse", which puts the disc on the
  // retrieval list.
  if (alreadyInHand !== undefined && typeof alreadyInHand !== 'boolean') {
    return Response.json({ error: 'Virheellinen tieto noutolistasta.' }, { status: 422 });
  }

  try {
    const outcome = await markForDisposal(
      externalId,
      { canBeSoldOrDonatedDate, canBeSoldOrDonatedMethod: canBeSoldOrDonatedMethod ?? null },
      request,
    );

    const refusal = markRefusal(outcome);

    if (refusal) {
      return refusal;
    }

    // The disc is off the public list now but still on the shelf, so it goes on
    // the retrieval list — unless the admin says it is already in hand, when
    // there is nothing to fetch. After the mark, not before: an errand for a disc
    // the club never released would be a trip for nothing.
    const supabase = createSupabaseServerClient(request);
    const errandFailure = alreadyInHand
      ? await completeDisposalErrand(supabase, externalId)
      : await requestDisposalErrand(supabase, externalId);

    if (errandFailure) {
      return Response.json({ error: errandFailure }, { status: 500 });
    }

    return Response.json({ marked: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Kiekon merkitseminen myytäväksi tai lahjoitettavaksi epäonnistui.';

    return Response.json({ error: message }, { status: 500 });
  }
}
