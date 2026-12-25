import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fieldNames, type DiscEditValues } from '~/features/discs/edit/discEdit';
import { editDiscFromForm } from '~/features/discs/edit/editDiscFromForm.server';
import { queryDiscForEdit } from '~/features/discs/edit/queryDiscForEdit.server';
import { requestDisposalErrand } from '~/features/discs/retrieval/requestDisposalErrand.server';

// Everything that would reach Supabase is replaced: local development shares the
// production database.
vi.mock('~/models/utils', () => ({
  createSupabaseServerClient: () => ({}),
  isUserLoggedIn: async () => true,
}));
vi.mock('~/features/discs/edit/queryDiscForEdit.server', () => ({ queryDiscForEdit: vi.fn() }));
vi.mock('~/features/discs/edit/queryUpdateDisc.server', () => ({ queryUpdateDisc: async () => 'updated' }));
vi.mock('~/features/discs/retrieval/requestDisposalErrand.server', () => ({
  requestDisposalErrand: vi.fn(async () => null),
}));

const EXTERNAL_ID = '3f8a1c2e-5b6d-4a7f-9c0e-1d2b3a4c5d6e';

const stored = (canBeSoldOrDonated: boolean) =>
  ({
    discName: 'Destroyer, Star',
    discColour: 'Punainen',
    canBeSoldOrDonated,
    canBeSoldOrDonatedDate: canBeSoldOrDonated ? '2026-09-01' : null,
    canBeSoldOrDonatedMethod: null,
    course: null,
  }) as DiscEditValues;

function releasedForm() {
  const form = new FormData();

  form.set(fieldNames.discName, 'Destroyer, Star');
  form.set(fieldNames.canBeSoldOrDonated, 'on');
  form.set(fieldNames.canBeSoldOrDonatedDate, '2026-09-01');

  return form;
}

const save = (form: FormData) => editDiscFromForm(new Request('http://localhost/'), EXTERNAL_ID, form);

describe('editDiscFromForm: the retrieval errand', () => {
  beforeEach(() => {
    vi.stubEnv('APP_CLUB_ID', '2');
    vi.mocked(requestDisposalErrand).mockClear();
  });

  it('is requested when the box has just been ticked', async () => {
    vi.mocked(queryDiscForEdit).mockResolvedValue(stored(false));

    await save(releasedForm());

    expect(requestDisposalErrand).toHaveBeenCalledOnce();
  });

  // Spec 14: writing it again would open a new row and put a disc already in
  // hand back on the list.
  it('is not requested again by a save on a disc already released', async () => {
    vi.mocked(queryDiscForEdit).mockResolvedValue(stored(true));

    await save(releasedForm());

    expect(requestDisposalErrand).not.toHaveBeenCalled();
  });
});
