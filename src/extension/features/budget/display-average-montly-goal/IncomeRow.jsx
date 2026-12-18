import React, { useState } from 'react';
import { parseGBP, pounds } from 'toolkit/core/common/slack-income';
import { FormattedCurrency } from './FormattedCurrency';

export function IncomeRow({ amount, temporary, onChange }) {
  const [draft, setDraft] = useState(null);
  const parsed = draft === null ? null : parseGBP(draft);
  if (draft !== null)
    return (
      <div
        className="tk-slack-editor"
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Escape') setDraft(null);
          if (event.key === 'Enter') {
            event.preventDefault();
            if (parsed !== null) {
              onChange(parsed);
              setDraft(null);
            }
          }
        }}
      >
        <label>
          Temporary total (£, including Papa)
          <input
            autoFocus
            inputMode="decimal"
            autoComplete="off"
            value={draft}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        {parsed === null && (
          <small role="alert">Enter a non-negative amount with up to two decimal places.</small>
        )}
        <div>
          <button
            type="button"
            disabled={parsed === null}
            onClick={() => {
              onChange(parsed);
              setDraft(null);
            }}
          >
            Apply
          </button>
          <button type="button" onClick={() => setDraft(null)}>
            Cancel
          </button>
        </div>
        <small>Resets on reload. Your saved income stays unchanged.</small>
      </div>
    );
  return (
    <div className="colorize-currency tk-slack-income">
      <div>
        <button
          type="button"
          title="Try a temporary monthly income"
          onClick={() => setDraft(pounds(amount))}
        >
          {temporary ? 'Temporary Income' : 'Total Income'}
        </button>
        {temporary && (
          <button type="button" onClick={() => onChange(null)}>
            Reset
          </button>
        )}
      </div>
      <FormattedCurrency amount={amount} />
    </div>
  );
}
