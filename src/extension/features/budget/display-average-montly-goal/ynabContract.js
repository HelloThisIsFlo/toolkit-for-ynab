// The fields used by Average Monthly Slack. Paths are tried in order.
const ynabContract = {
  isChecked: ['boolean', 'isChecked'],
  group: ['string', 'masterCategory.name'],
  type: ['MF, NEED, TBD, TB, DEBT or null', 'goalType'],
  monthly: ['amount', 'goalTarget', 'monthlySubCategoryBudgetCalculation.goalTarget'],
  amount: ['amount', 'goalTargetAmount', 'subCategory.goalTargetAmount'],
  cadence: ['0, 1, 2 or 13', 'goalCadence', 'subCategory.goalCadence'],
  frequency: ['positive integer', 'goalCadenceFrequency', 'subCategory.goalCadenceFrequency'],
  month: ['date', 'budgetMonth'],
  start: [
    'date',
    'goalStartedOnDate',
    'subCategory.goalStartedOnDate',
    'goalCreatedOn',
    'subCategory.goalCreatedOn',
    'subCategory.__goalCreatedOn',
  ],
  end: ['date', 'goalTargetDate', 'subCategory.goalTargetDate'],
};

// Count calendar months inclusively, even for targets created mid-month.
function monthIndex(value) {
  const raw = value?.getUTCTime?.() ?? value?.toISOString?.() ?? value;
  if (typeof raw === 'string' && !/^\d{4}-\d{2}-\d{2}(T|$)/.test(raw)) return NaN;
  if (typeof raw !== 'string' && typeof raw !== 'number') return NaN;
  const date = new Date(raw);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

const checks = {
  boolean: (v) => typeof v === 'boolean',
  string: (v) => typeof v === 'string',
  amount: Number.isFinite,
  'positive integer': (v) => Number.isInteger(v) && v > 0,
  'MF, NEED, TBD, TB, DEBT or null': (v) => ['MF', 'NEED', 'TBD', 'TB', 'DEBT', null].includes(v),
  '0, 1, 2 or 13': (v) => [0, 1, 2, 13].includes(v),
  date: Number.isFinite,
};

function validate(row, report) {
  const data = {};
  function read(key) {
    const [expected, ...paths] = ynabContract[key];
    let value;
    for (const path of paths) {
      try {
        value = path.split('.').reduce((obj, field) => obj?.[field], row);
        if (value != null || key === 'type') {
          const parsed = expected === 'date' ? monthIndex(value) : value;
          if (checks[expected](parsed)) {
            data[key] = parsed;
            return;
          }
          const actual =
            ['type', 'cadence', 'frequency'].includes(key) && typeof value !== 'object'
              ? String(value)
              : typeof value;
          report(path + ' expected ' + expected + ', got ' + actual);
          return;
        }
      } catch {
        report(path + ' threw while reading ' + expected);
        return;
      }
    }
    report(paths.join(' or ') + ' missing (expected ' + expected + ')');
  }

  read('isChecked');
  read('group');
  if (data.group?.includes('🔽')) return data;
  read('type');
  if (data.type === 'MF') read('monthly');
  if (['NEED', 'TBD', 'TB'].includes(data.type)) read('amount');
  if (data.type === 'NEED') {
    read('cadence');
    if (data.cadence > 0) read('frequency');
  }
  if (data.type === 'TBD' || data.cadence === 0) {
    read('month');
    read('start');
    read('end');
    if (data.end < data.start) report('goalTargetDate precedes the start month');
  }
  return data;
}

function monthlyGoal(data) {
  const { type, monthly, month, start, end, amount, cadence, frequency } = data;
  if (type === 'MF') return monthly;
  if (type === 'TBD' || cadence === 0) {
    return month < start || month > end ? 0 : amount / (end - start + 1);
  }
  if (type === 'NEED') {
    const perMonth = { 1: 1, 2: 52 / 12, 13: 1 / 12 };
    return (amount * perMonth[cadence]) / frequency;
  }
  return 0;
}

export function reviewGoals(elements, lookup) {
  const errors = new Map();
  const rows = [];
  function report(message, label) {
    if (!errors.has(message)) errors.set(message, []);
    errors.get(message).push(label);
  }
  if (!elements.length) report('No .budget-table-row.is-sub-category rows found', 'Budget');
  elements.forEach((element, index) => {
    const label = 'Row ' + (index + 1);
    const id = element.dataset.entityId;
    if (!id) return report('Missing data-entity-id', label);
    try {
      const row = lookup(id);
      if (!row) return report('getBudgetMonthDisplaySubCategory returned no category', label);
      const name = row.displayName || row.subCategory?.name;
      const title = typeof name === 'string' ? name : label;
      const data = validate(row, (message) => report(message, title));
      rows.push({ ...data, id, name: title });
    } catch {
      report('getBudgetMonthDisplaySubCategory failed', label);
    }
  });
  if (errors.size) return { errors };
  const selected = rows.filter((row) => row.isChecked);
  const active = selected.length ? selected : rows;
  // Keep unrounded contributions as the single source for both totals and drill-downs.
  const items = { goals: [], buffers: [] };
  for (const row of active) {
    const buffer = row.type === 'TB';
    const value = buffer ? row.amount : monthlyGoal(row);
    if (value !== 0) items[buffer ? 'buffers' : 'goals'].push({ ...row, value });
  }
  const total = (entries) => entries.reduce((sum, entry) => sum + entry.value, 0);
  return {
    errors,
    items,
    selectedCount: selected.length,
    goals: total(items.goals),
    buffers: total(items.buffers),
    debt: active.filter((row) => row.type === 'DEBT').length,
  };
}
