import * as React from 'react';
import { localToolkitStorage } from 'toolkit/core/common/storage';
import {
  INCOME_KEY,
  Income,
  parseGBP,
  pounds,
  totalIncome,
} from 'toolkit/core/common/slack-income';
import './income.scss';

export function IncomeSettings() {
  const [net, setNet] = React.useState('');
  const [papa, setPapa] = React.useState('0');
  const [status, setStatus] = React.useState('Loading…');
  const [busy, setBusy] = React.useState(true);
  React.useEffect(() => {
    localToolkitStorage
      .getStorageItem(INCOME_KEY)
      .then((saved: Income | undefined) => {
        if (saved && totalIncome(saved) !== null) {
          setNet(pounds(saved.net));
          setPapa(pounds(saved.papa));
        }
        setStatus('');
      })
      .catch(() => setStatus('Could not read income. Reopen settings to retry.'))
      .finally(() => setBusy(false));
  }, []);
  const base = parseGBP(net);
  const extra = parseGBP(papa);
  const income = base === null || extra === null ? null : { net: base, papa: extra };
  const total = totalIncome(income);
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!income || total === null || busy) return;
    setBusy(true);
    try {
      await localToolkitStorage.setStorageItem(INCOME_KEY, income);
      const saved = await localToolkitStorage.getStorageItem(INCOME_KEY);
      if (saved?.net !== income.net || saved?.papa !== income.papa) throw new Error();
      setStatus('Saved on this browser.');
    } catch {
      setStatus('Could not save. Please retry.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="tk-income-settings" onSubmit={save}>
      <label>
        Monthly take-home (£)
        <input
          disabled={busy}
          inputMode="decimal"
          autoComplete="off"
          value={net}
          onChange={(e) => {
            setNet(e.target.value);
            setStatus('');
          }}
        />
      </label>
      <label>
        From Papa (£)
        <input
          disabled={busy}
          inputMode="decimal"
          autoComplete="off"
          value={papa}
          onChange={(e) => {
            setPapa(e.target.value);
            setStatus('');
          }}
        />
      </label>
      <button className="button primary size-s" disabled={busy || total === null} type="submit">
        Save income
      </button>
      <div role="status">
        {!busy &&
          (total === null
            ? 'Enter both amounts in pounds, using 0 for none.'
            : 'Monthly total £' + pounds(total))}{' '}
        {status}
      </div>
    </form>
  );
}
