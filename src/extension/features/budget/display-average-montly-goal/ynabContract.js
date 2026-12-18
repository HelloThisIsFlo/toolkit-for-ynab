// The fields used by Average Monthly Slack.
const ynabContract = {
  isChecked: ['boolean', 'isChecked'],
  group: ['string', 'masterCategory.name'],
  type: ['MF, NEED, TBD, TB, DEBT or null', 'goalType'],
  monthly: ['amount', 'goalTarget'],
  amount: ['amount', 'goalTargetAmount'],
  cadence: ['0, 1, 2 or 13', 'goalCadence'],
  frequency: ['positive integer', 'goalCadenceFrequency'],
  month: ['date', 'budgetMonth'],
  start: ['date', 'goalStartedOnDate'],
  end: ['date', 'goalTargetDate'],
};

const checks = {
  boolean: (v) => typeof v === 'boolean',
  string: (v) => typeof v === 'string',
  amount: Number.isFinite,
  'positive integer': (v) => Number.isInteger(v) && v > 0,
  'MF, NEED, TBD, TB, DEBT or null': (v) => ['MF', 'NEED', 'TBD', 'TB', 'DEBT', null].includes(v),
  '0, 1, 2 or 13': (v) => [0, 1, 2, 13].includes(v),
  date: (v) =>
    typeof v === 'object' &&
    typeof v.isBefore === 'function' &&
    typeof v.isAfter === 'function' &&
    typeof v.monthsApart === 'function',
};

function validate(row, report) {
  const data = {};
  function read(key) {
    const [expected, path] = ynabContract[key];
    try {
      const value = path.split('.').reduce((obj, field) => obj?.[field], row);
      if (value == null && key !== 'type') {
        report(path + ' missing (expected ' + expected + ')');
      } else if (checks[expected](value)) {
        data[key] = value;
      } else {
        const actual =
          ['type', 'cadence', 'frequency'].includes(key) && typeof value !== 'object'
            ? String(value)
            : typeof value;
        report(path + ' expected ' + expected + ', got ' + actual);
      }
    } catch {
      report(path + ' threw while reading ' + expected);
    }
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
    const { month, start, end } = data;
    if (month && start && end) {
      try {
        const before = month.isBefore(start);
        const after = month.isAfter(end);
        const duration = end.monthsApart(start) + 1;
        if (typeof before !== 'boolean' || typeof after !== 'boolean') {
          report('budgetMonth.isBefore / isAfter expected boolean results');
        } else if (!Number.isInteger(duration) || duration < 1) {
          report('goalTargetDate.monthsApart returned an invalid duration');
        } else {
          data.monthly = before || after ? 0 : data.amount / duration;
        }
      } catch {
        report('Date comparison failed for budgetMonth, goalStartedOnDate and goalTargetDate');
      }
    }
  }
  return data;
}

function monthlyGoal(data) {
  const { type, monthly, amount, cadence, frequency } = data;
  if (type === 'MF' || type === 'TBD' || cadence === 0) return monthly;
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
      rows.push(
        validate(row, (message) =>
          report(message, typeof row.displayName === 'string' ? row.displayName : label),
        ),
      );
    } catch {
      report('getBudgetMonthDisplaySubCategory failed', label);
    }
  });
  if (errors.size) return { errors };
  const selected = rows.filter((row) => row.isChecked);
  const active = selected.length ? selected : rows;
  return {
    errors,
    goals: active.reduce((sum, row) => sum + monthlyGoal(row), 0),
    buffers: active.reduce((sum, row) => sum + (row.type === 'TB' ? row.amount : 0), 0),
    debt: active.filter((row) => row.type === 'DEBT').length,
  };
}
