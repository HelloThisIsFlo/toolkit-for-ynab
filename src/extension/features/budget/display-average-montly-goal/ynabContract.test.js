import { reviewGoals } from './ynabContract';

const review = (...rows) =>
  reviewGoals(
    rows.map((_, i) => ({ dataset: { entityId: String(i) } })),
    (id) => ({
      displayName: 'Example',
      isChecked: false,
      masterCategory: { name: 'Monthly' },
      ...rows[id],
    }),
  );
const once = {
  goalType: 'TBD',
  budgetMonth: '2026-12-01',
  subCategory: { __goalCreatedOn: { getUTCTime: () => Date.UTC(2026, 11, 18) } },
  goalTargetDate: '2027-02-01',
  goalTargetAmount: 600,
};

test('includes the creation month and last month across years', () => {
  expect(review(once).goals).toBe(200);
  expect(
    review({ ...once, budgetMonth: '2027-02-01', goalType: 'NEED', goalCadence: 0 }).goals,
  ).toBe(200);
  expect(review({ ...once, budgetMonth: '2027-03-01' }).goals).toBe(0);
});
test('collects all failures without producing partial totals', () => {
  const result = review(
    { ...once, subCategory: null, isChecked: 1 },
    { goalType: 'NEED', goalCadence: 99 },
  );
  expect(result.goals).toBeUndefined();
  expect(result.errors.size).toBe(4);
  expect([...result.errors.keys()].join(' ')).toMatch(/goalCreatedOn/);
  expect([...result.errors.keys()].join(' ')).toMatch(/got 99/);
});
test('ignores irrelevant fields and reports excluded debt', () => {
  expect(
    review(
      { goalType: null },
      { goalType: 'DEBT' },
      { goalType: 'MF', goalTarget: 20 },
      { goalType: 'TB', goalTargetAmount: 15 },
      { masterCategory: { name: '🔽' } },
    ),
  ).toMatchObject({ goals: 20, buffers: 15, debt: 1 });
});
test('only checked rows contribute when selected', () => {
  expect(review(once, { goalType: 'MF', goalTarget: 0, isChecked: true })).toMatchObject({
    goals: 0,
    buffers: 0,
  });
});
test.each([
  [1, 60],
  [2, 260],
  [13, 5],
])('repeating cadence %i', (goalCadence, goal) => {
  expect(
    review({ goalType: 'NEED', goalCadence, goalCadenceFrequency: 2, goalTargetAmount: 120 }).goals,
  ).toBeCloseTo(goal);
});
test('handles unavailable or throwing lookups', () => {
  const elements = [{ dataset: { entityId: 'a' } }];
  expect(reviewGoals(elements, () => null).errors.size).toBe(1);
  expect(
    reviewGoals(elements, () => {
      throw new Error();
    }).errors.size,
  ).toBe(1);
  expect(reviewGoals([], () => null).errors.size).toBe(1);
});

test('prefers the original start date and accepts public creation dates', () => {
  expect(review({ ...once, goalStartedOnDate: '2026-11-01' }).goals).toBe(150);
  expect(review({ ...once, subCategory: { goalCreatedOn: '2026-12-18' } }).goals).toBe(200);
});
test('keeps diagnostics when the start date is invalid', () => {
  const result = review({ ...once, goalCreatedOn: 'bad date' });
  expect(result.goals).toBeUndefined();
  expect([...result.errors.keys()].join(' ')).toMatch(/goalCreatedOn/);
});

test('drill-down reconciles monthly contributions and keeps buffers separate', () => {
  const result = review(
    once,
    {
      displayName: 'Weekly',
      goalType: 'NEED',
      goalCadence: 2,
      goalCadenceFrequency: 1,
      goalTargetAmount: 100,
      masterCategory: { name: 'Food' },
    },
    { goalType: 'TB', goalTargetAmount: 300 },
    { goalType: 'DEBT' },
    { ...once, budgetMonth: '2027-05-01' },
    { ...once, masterCategory: { name: '🔽' } },
  );
  expect(result.items.goals).toHaveLength(2);
  expect(result.items.goals[1]).toMatchObject({ name: 'Weekly', group: 'Food' });
  expect(result.items.goals[1].value + 200).toBe(result.goals);
  expect(result.items.buffers).toHaveLength(1);
  expect(result.items.buffers[0].value).toBe(result.buffers);
});
test('breakdown follows checked categories even when they have no contribution', () => {
  const result = review(once, { goalType: null, isChecked: true });
  expect(result.selectedCount).toBe(1);
  expect(result.items).toEqual({ goals: [], buffers: [] });
});
