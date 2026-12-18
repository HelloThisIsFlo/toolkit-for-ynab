import { parseGBP, totalIncome, pounds } from './slack-income';
test.each([
  ['0', 0],
  ['£1,234.56', 1234560],
  [' 12.7 ', 12700],
  ['10', 10000],
] as const)('parses %s in milliunits', (input, amount) => {
  expect(parseGBP(input)).toBe(amount);
  expect(parseGBP(pounds(amount))).toBe(amount);
});
test.each(['', '-1', '1.234', '1,23', 'NaN', 'Infinity', '1e3'])('rejects %s', (text) =>
  expect(parseGBP(text)).toBeNull(),
);
test('combines saved amounts and distinguishes unset from zero', () => {
  expect(totalIncome()).toBeNull();
  expect(totalIncome({ net: 0, papa: 0 })).toBe(0);
  expect(totalIncome({ net: 2000500, papa: 100000 })).toBe(2100500);
});
