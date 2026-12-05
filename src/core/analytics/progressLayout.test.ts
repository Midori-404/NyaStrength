import {
  DEFAULT_PROGRESS_LAYOUT,
  PROGRESS_SECTIONS,
  isDefaultLayout,
  moveSection,
  normalizeProgressLayout,
  sectionTitle,
  toggleSection,
  visibleSections,
} from './progressLayout';

describe('progress layout', () => {
  it('defaults to a short screen: summary, volume per week and exercise progress', () => {
    expect(visibleSections(DEFAULT_PROGRESS_LAYOUT)).toEqual([
      'summary',
      'volumePerPeriod',
      'exercise',
    ]);
    expect(DEFAULT_PROGRESS_LAYOUT.map((i) => i.id)).toEqual([...PROGRESS_SECTIONS]);
    expect(isDefaultLayout(DEFAULT_PROGRESS_LAYOUT)).toBe(true);
  });

  it.each([null, undefined, 'x', 42, { id: 'summary' }, [{ id: 'summary' }]])(
    'falls back to the default for invalid stored value %p',
    (stored) => {
      expect(normalizeProgressLayout(stored)).toEqual(DEFAULT_PROGRESS_LAYOUT);
    },
  );

  it('keeps stored order, drops unknown and duplicate ids, appends new sections', () => {
    const layout = normalizeProgressLayout([
      { id: 'records', visible: true },
      { id: 'removedInOldVersion', visible: true },
      { id: 'summary', visible: false },
      { id: 'records', visible: false },
    ]);
    expect(layout.slice(0, 2)).toEqual([
      { id: 'records', visible: true },
      { id: 'summary', visible: false },
    ]);
    expect(layout.map((i) => i.id).sort()).toEqual([...PROGRESS_SECTIONS].sort());
    expect(layout.slice(2).every((i) => i.visible)).toBe(true);
    expect(layout.slice(2).map((i) => i.id)).toEqual(
      PROGRESS_SECTIONS.filter((id) => id !== 'records' && id !== 'summary'),
    );
  });

  it('toggles visibility without mutating', () => {
    const shown = toggleSection(DEFAULT_PROGRESS_LAYOUT, 'duration');
    expect(visibleSections(shown)).toContain('duration');
    expect(visibleSections(DEFAULT_PROGRESS_LAYOUT)).not.toContain('duration');
    expect(isDefaultLayout(shown)).toBe(false);
    expect(isDefaultLayout(toggleSection(shown, 'duration'))).toBe(true);
  });

  it('moves sections up and down and ignores moves past either end', () => {
    const up = moveSection(DEFAULT_PROGRESS_LAYOUT, 'records', -1);
    expect(up.map((i) => i.id).slice(-2)).toEqual(['records', 'exercise']);
    expect(moveSection(DEFAULT_PROGRESS_LAYOUT, 'summary', -1)).toBe(DEFAULT_PROGRESS_LAYOUT);
    expect(moveSection(DEFAULT_PROGRESS_LAYOUT, 'records', 1)).toBe(DEFAULT_PROGRESS_LAYOUT);
    const down = moveSection(DEFAULT_PROGRESS_LAYOUT, 'summary', 1);
    expect(down[0]!.id).toBe('volumePerPeriod');
    expect(down[1]!.id).toBe('summary');
  });

  it('names period charts by bucket size', () => {
    expect(sectionTitle('volumePerPeriod')).toBe('Volume per week');
    expect(sectionTitle('workoutsPerPeriod', 'month')).toBe('Workouts per month');
    expect(sectionTitle('records', 'month')).toBe('Recent records');
  });
});
