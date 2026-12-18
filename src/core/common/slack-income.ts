// Local-only key, deliberately outside Toolkit's feature export.
export const INCOME_KEY = 'average-monthly-slack-income';
export type Income = { net: number; papa: number };

export function parseGBP(text: string): number | null {
  const value = text.trim().replace(/^£\s*/, '');
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, pennies = ''] = value.replace(/,/g, '').split('.');
  const amount = Number(whole) * 1000 + Number(pennies.padEnd(2, '0')) * 10;
  return validAmount(amount) ? amount : null;
}

export function validAmount(amount: number) {
  return Number.isSafeInteger(amount) && amount >= 0 && amount % 10 === 0;
}

export function totalIncome(income?: Income | null) {
  if (!income || !validAmount(income.net) || !validAmount(income.papa)) return null;
  const total = income.net + income.papa;
  return validAmount(total) ? total : null;
}

export function pounds(amount: number) {
  return (amount / 1000).toFixed(2).replace(/\.00$/, '');
}
