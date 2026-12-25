import { describe, expect, it } from 'vitest';

import { PUSKASOTURIT, TALIN_TALLAAJAT } from './clubs';
import { getDiscCourseNames } from './courses';

// Whether a club gets a course at all — the disc list's "Rata" column, the
// "Kaikki kiekot" search, and the responses and retrieval cards — hangs on this
// list being non-empty.
describe('getDiscCourseNames', () => {
  it('offers Puskasoturit its courses by their short names', () => {
    expect(getDiscCourseNames(PUSKASOTURIT)).toEqual(['Oittaa', 'Äijänpelto']);
  });

  it('offers nothing to Talin Tallaajat, which records no course per disc', () => {
    expect(getDiscCourseNames(TALIN_TALLAAJAT)).toEqual([]);
  });
});
