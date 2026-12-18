import React, { useState } from 'react';
import { formatCurrency } from 'toolkit/extension/utils/currency';
import { FormattedCurrency } from './FormattedCurrency';

const labels = { goals: 'Average Monthly Goals', buffers: 'Total Buffers' };
const largestFirst = (a, b) => b.value - a.value || a.name.localeCompare(b.name);
const sum = (rows) => rows.reduce((total, row) => total + row.value, 0);

function basis(row) {
  if (row.type === 'TB') return 'Full refill from zero';
  if (row.type === 'MF') return 'Monthly target';
  const amount = formatCurrency(row.amount);
  if (row.type === 'TBD' || row.cadence === 0) {
    const months = row.end - row.start + 1;
    return amount + ' over ' + months + (months === 1 ? ' month' : ' months');
  }
  const period = { 1: 'month', 2: 'week', 13: 'year' }[row.cadence];
  return (
    amount +
    (row.frequency === 1 ? ' per ' + period : ' every ' + row.frequency + ' ' + period + 's')
  );
}

function groupByName(entries) {
  const groups = new Map();
  for (const entry of entries) {
    if (!groups.has(entry.group)) groups.set(entry.group, []);
    groups.get(entry.group).push(entry);
  }
  return Array.from(groups, ([name, rows]) => ({ name, rows, value: sum(rows) })).sort(
    largestFirst,
  );
}

function Share({ amount, total }) {
  const percent = total > 0 ? Math.max(0, Math.min(100, (100 * amount) / total)) : 0;
  return (
    <span className="tk-share">
      <span className="tk-track">
        <span style={{ width: percent + '%' }} />
      </span>
      <span>{percent > 0 && percent < 1 ? '<1' : Math.round(percent)}%</span>
    </span>
  );
}

function Category({ row, total }) {
  return (
    <li>
      <div className="tk-pair">
        <span>{row.name}</span>
        <FormattedCurrency amount={row.value} />
      </div>
      <div className="tk-basis">
        {total !== undefined && <>{row.group} · </>}
        {basis(row)}
      </div>
      {total !== undefined && <Share amount={row.value} total={total} />}
    </li>
  );
}

function Group({ group, total, searching }) {
  const [open, setOpen] = useState(searching);
  return (
    <li>
      <button
        type="button"
        className="tk-group"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="tk-pair">
          <span>
            <span aria-hidden="true">{open ? '▾' : '▸'} </span>
            {group.name}
          </span>
          <FormattedCurrency amount={group.value} />
        </span>
        <Share amount={group.value} total={total} />
      </button>
      {open && (
        <ul className="tk-members">
          {group.rows.map((row) => (
            <Category key={row.id} row={row} />
          ))}
        </ul>
      )}
    </li>
  );
}

function Explorer({ entries, total, selectedCount, kind }) {
  const [flat, setFlat] = useState(false);
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const matches = entries
    .filter((row) => (row.group + ' ' + row.name).toLowerCase().includes(term))
    .sort(largestFirst);
  const scope = selectedCount ? selectedCount + ' selected' : 'Current view';
  return (
    <section className="tk-explorer" aria-label={labels[kind] + ' breakdown'}>
      <div className="tk-modes">
        <button type="button" aria-pressed={!flat} onClick={() => setFlat(false)}>
          Groups
        </button>
        <button type="button" aria-pressed={flat} onClick={() => setFlat(true)}>
          Categories
        </button>
      </div>
      {entries.length > 1 && (
        <input
          type="search"
          placeholder="Find a group or category"
          aria-label="Filter this breakdown"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') setQuery('');
          }}
        />
      )}
      <div className="tk-pair tk-scope" role="status">
        <span>
          {scope} · {matches.length} {matches.length === 1 ? 'item' : 'items'}
        </span>
        <FormattedCurrency amount={sum(matches)} />
      </div>
      {matches.length ? (
        <ul className="user-data">
          {flat
            ? matches.map((row) => <Category key={row.id} row={row} total={total} />)
            : groupByName(matches).map((group) => (
                <Group
                  key={String(!!term) + group.name}
                  group={group}
                  total={total}
                  searching={!!term}
                />
              ))}
        </ul>
      ) : (
        <div className="tk-basis">
          {term ? 'No matches.' : 'No ' + kind + ' contribute to this total.'}
        </div>
      )}
      {matches.length > 0 && (
        <div className="tk-basis">
          {kind === 'goals' ? 'Monthly averages' : 'Full target balances'} · % of{' '}
          {term ? 'unfiltered ' : ''}total
        </div>
      )}
    </section>
  );
}

export function GoalDetails({ review }) {
  const [open, setOpen] = useState(null);
  return Object.entries(labels).map(([kind, label]) => (
    <React.Fragment key={kind}>
      <button
        type="button"
        className="tk-detail-toggle colorize-currency"
        aria-expanded={open === kind}
        onClick={() => setOpen(open === kind ? null : kind)}
      >
        <span>
          {label} <span aria-hidden="true">{open === kind ? '▾' : '▸'}</span>
        </span>
        <FormattedCurrency amount={-review[kind]} />
      </button>
      {open === kind && (
        <Explorer
          key={review.selectedCount + ':' + review.items[kind].length}
          kind={kind}
          entries={review.items[kind]}
          total={review[kind]}
          selectedCount={review.selectedCount}
        />
      )}
    </React.Fragment>
  ));
}
