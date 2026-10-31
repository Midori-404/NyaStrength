import { CLUB_LIFTS, computeBadges, type BadgeInputs } from './badges';

const day = (n: number) => Date.UTC(2026, 0, 5) + (n - 1) * 86_400_000; // Mon 5 Jan 2026
const sessions = (days: number[], volume = 1000) =>
  days.map((d, i) => ({ id: `s${i + 1}`, startedAt: day(d), totalVolumeKg: volume }));
const input = (patch: Partial<BadgeInputs>): BadgeInputs => ({
  sessions: [],
  records: [],
  liftMaxima: [],
  weekStartsOn: 1,
  ...patch,
});
const keys = (b: ReturnType<typeof computeBadges>) => b.map((x) => x.key);

describe('badges', () => {
  it('nothing without workouts', () => {
    expect(computeBadges(input({}))).toEqual([]);
  });

  it('awards workout-count badges on the session that reached the count', () => {
    const b = computeBadges(
      input({ sessions: sessions(Array.from({ length: 12 }, (_, i) => i * 2 + 1)) }),
    );
    expect(keys(b)).toContain('first_workout');
    expect(b.find((x) => x.key === 'workouts_10')).toMatchObject({
      sourceId: 's10',
      achievedAt: day(19),
    });
    expect(keys(b)).not.toContain('workouts_50');
  });

  it('counts weekly streaks and resets on a missed week', () => {
    // weeks 1,2,3 then gap (week 4 missing) then weeks 5,6,7,8
    const b1 = computeBadges(input({ sessions: sessions([1, 8, 15, 29, 36, 43]) }));
    expect(keys(b1)).not.toContain('streak_4');
    const b2 = computeBadges(input({ sessions: sessions([1, 3, 8, 15, 22]) })); // two in week 1 count once
    expect(b2.find((x) => x.key === 'streak_4')).toMatchObject({ achievedAt: day(22) });
  });

  it('awards record badges and the ten-tonne day', () => {
    const b = computeBadges(
      input({
        sessions: [{ id: 'big', startedAt: day(3), totalVolumeKg: 10_500 }],
        records: [{ sessionId: 'big', achievedAt: day(3) }],
      }),
    );
    expect(keys(b)).toEqual(['first_workout', 'first_pr', 'session_10t']);
  });

  it('awards strength clubs from the first qualifying lift', () => {
    const bench = CLUB_LIFTS[0]!;
    const b = computeBadges(
      input({
        sessions: sessions([1, 2]),
        liftMaxima: [
          { exerciseId: bench.exerciseId, sessionId: 's1', performedAt: day(1), maxWeightKg: 97.5 },
          { exerciseId: bench.exerciseId, sessionId: 's2', performedAt: day(2), maxWeightKg: 100 },
        ],
      }),
    );
    expect(b.find((x) => x.key === 'club_bench_100')).toMatchObject({
      sourceId: 's2',
      achievedAt: day(2),
    });
    expect(keys(b)).not.toContain('club_squat_140');
  });
});
