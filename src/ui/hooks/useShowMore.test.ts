import { pageOf } from './useShowMore';

describe('pageOf', () => {
  it('returns the first page and the remainder', () => {
    const items = Array.from({ length: 75 }, (_, i) => i);
    expect(pageOf(items, 30)).toMatchObject({ remaining: 45 });
    expect(pageOf(items, 30).visible).toHaveLength(30);
    expect(pageOf(items, 90)).toMatchObject({ remaining: 0 });
    expect(pageOf([], 30)).toEqual({ visible: [], remaining: 0 });
  });
});
