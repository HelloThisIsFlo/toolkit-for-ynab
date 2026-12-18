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
const date = (month) => ({
  month,
  isBefore: (other) => month < other.month,
  isAfter: (other) => month > other.month,
  monthsApart: (other) => month - other.month,
});
const once = {
  goalType: 'TBD',
  budgetMonth: date(12),
  goalStartedOnDate: date(12),
  goalTargetDate: date(14),
  goalTargetAmount: 600,
};

test('includes the creation month and last month across years', () => {
  expect(review(once).goals).toBe(200);
  expect(review({ ...once, budgetMonth: date(14), goalType: 'NEED', goalCadence: 0 }).goals).toBe(
    200,
  );
  expect(review({ ...once, budgetMonth: date(15) }).goals).toBe(0);
});
test('shows the missing start field even when the category has a creation date', () => {
  const result = review({
    ...once,
    goalStartedOnDate: undefined,
    subCategory: { __goalCreatedOn: date(12) },
  });
  expect(result.errors.get('goalStartedOnDate missing (expected date)')).toEqual(['Example']);
  expect(result.goals).toBeUndefined();
});
test('collects all failures without producing partial totals', () => {
  const result = review(
    { ...once, goalStartedOnDate: undefined, isChecked: 1 },
    { goalType: 'NEED', goalCadence: 99 },
  );
  expect(result.goals).toBeUndefined();
  expect(result.errors.size).toBe(4);
  expect([...result.errors.keys()].join(' ')).toMatch(/goalStartedOnDate/);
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
