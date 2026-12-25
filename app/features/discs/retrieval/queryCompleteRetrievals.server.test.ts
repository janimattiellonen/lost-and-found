import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { queryCompleteRetrievals } from './queryCompleteRetrievals.server';

const EXTERNAL_ID = '3f8a1c2e-5b6d-4a7f-9c0e-1d2b3a4c5d6e';

/**
 * A stand-in for the two queries the function makes, recording the filters put
 * on the update. Never reaches a database: local development shares the
 * production one.
 */
function stubSupabase() {
  const filters: string[] = [];

  const update = {
    in: (column: string) => (filters.push(`in:${column}`), update),
    is: (column: string, value: unknown) => (filters.push(`is:${column}=${String(value)}`), update),
    then: (resolve: (result: { error: null }) => void) => resolve({ error: null }),
  };

  const lookup = {
    select: () => lookup,
    in: () => lookup,
    eq: () => Promise.resolve({ data: [{ id: 7 }], error: null }),
  };

  const supabase = {
    from: (table: string) => (table === 'discs' ? lookup : { update: () => update }),
  } as unknown as SupabaseClient;

  return { supabase, filters };
}

describe('queryCompleteRetrievals', () => {
  beforeEach(() => {
    vi.stubEnv('APP_CLUB_ID', '2');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('closes every open row by default, whatever handover it names', async () => {
    const { supabase, filters } = stubSupabase();

    await queryCompleteRetrievals(supabase, { externalIds: [EXTERNAL_ID] });

    expect(filters).toContain('is:retrieved_at=null');
    expect(filters).not.toContain('is:retrieval_method=null');
  });

  // Spec 03: a row with a method stays open when a disc is released in hand,
  // because an owner's request for the disc back is still a message to send.
  it('with onlyKeptByClub, leaves open the rows that name a handover', async () => {
    const { supabase, filters } = stubSupabase();

    await queryCompleteRetrievals(supabase, { externalIds: [EXTERNAL_ID], onlyKeptByClub: true });

    expect(filters).toContain('is:retrieved_at=null');
    expect(filters).toContain('is:retrieval_method=null');
  });
});
