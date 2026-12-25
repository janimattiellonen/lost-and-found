import { describe, expect, it } from 'vitest';

import { MAX_RETRIEVALS_PER_POST, parseRetrievedIds } from './parseRetrievedIds';

const first = '3f8a1c2e-5b6d-4a7f-9c0e-1d2b3a4c5d6e';
const second = '06adc151-9f6e-48a4-9abf-23e455150c38';

/** A post carrying the given values, each as its own `externalId` field. */
function post(...values: string[]): FormData {
  const formData = new FormData();

  for (const value of values) {
    formData.append('externalId', value);
  }

  return formData;
}

/** `count` distinct, valid external ids. */
function ids(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`);
}

describe('parseRetrievedIds', () => {
  it("reads a card's single id", () => {
    expect(parseRetrievedIds(post(first))).toEqual({ externalIds: [first] });
  });

  it('reads every id the bar posts, in the order posted', () => {
    expect(parseRetrievedIds(post(first, second))).toEqual({ externalIds: [first, second] });
  });

  it('counts a repeated id once', () => {
    expect(parseRetrievedIds(post(first, second, first))).toEqual({ externalIds: [first, second] });
  });

  it('refuses a post naming no disc', () => {
    expect(parseRetrievedIds(post())).toEqual({ error: 'Virheellinen kiekon tunniste.' });
  });

  it('refuses the whole post when any one value is not an external id', () => {
    expect(parseRetrievedIds(post(first, 'not-a-uuid'))).toEqual({ error: 'Virheellinen kiekon tunniste.' });
  });

  it('accepts as many discs as one post may close', () => {
    expect(parseRetrievedIds(post(...ids(MAX_RETRIEVALS_PER_POST)))).toEqual({
      externalIds: ids(MAX_RETRIEVALS_PER_POST),
    });
  });

  it('refuses one disc more than that', () => {
    expect(parseRetrievedIds(post(...ids(MAX_RETRIEVALS_PER_POST + 1)))).toEqual({
      error: `Yhdellä kertaa voi merkitä enintään ${MAX_RETRIEVALS_PER_POST} kiekkoa.`,
    });
  });

  it('applies the bound after removing repeats', () => {
    const repeated = [...ids(MAX_RETRIEVALS_PER_POST), ...ids(MAX_RETRIEVALS_PER_POST)];

    expect(parseRetrievedIds(post(...repeated))).toEqual({ externalIds: ids(MAX_RETRIEVALS_PER_POST) });
  });
});
