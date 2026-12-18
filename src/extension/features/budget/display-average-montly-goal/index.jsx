import React from 'react';
import { Feature } from 'toolkit/extension/features/feature';
import { createRoot } from 'react-dom/client';
import { formatCurrency } from 'toolkit/extension/utils/currency';
import { reviewGoals } from './ynabContract';
import { isCurrentRouteBudgetPage } from 'toolkit/extension/utils/ynab';

import { InspectorCard } from './InspectorCard';
import { FormattedCurrency } from './FormattedCurrency';
import { getBudgetMonthDisplaySubCategory } from '../utils';

import { validAmount } from 'toolkit/core/common/slack-income';
import { IncomeRow } from './IncomeRow';

const BreakdownItem = ({ label, children, className = '' }) => {
  return (
    <div className={className}>
      <div>{label}</div>
      <div>{children}</div>
    </div>
  );
};

export class DisplayAverageMonthlyGoals extends Feature {
  containerClass = 'tk-average-monthly-goals';

  injectCSS() {
    return require('./index.css');
  }

  shouldInvoke() {
    return isCurrentRouteBudgetPage();
  }

  onBudgetChanged() {
    this.override = null;
    this.destroy();
    if (this.shouldInvoke()) this.addAverageMonthlyGoals();
  }

  destroy() {
    this.root?.unmount();
    this.host?.remove();
    this.root = null;
    this.host = null;
  }

  addAverageMonthlyGoals() {
    const inspector = document.querySelector('.budget-inspector-content');
    if (!inspector) return;
    if (!this.host || !inspector.contains(this.host)) {
      this.destroy();
      this.host = document.createElement('div');
      this.host.className = this.containerClass;
      // Keep YNAB's first card as the anchor for other Toolkit features where CSS can order cards.
      const layout = window.getComputedStyle(inspector).display;
      if (layout.includes('flex') || layout.includes('grid')) inspector.append(this.host);
      else inspector.prepend(this.host);
      this.root = createRoot(this.host);
    }

    const elements = document.querySelectorAll('.budget-table-row.is-sub-category');
    const { errors, goals, buffers, debt } = reviewGoals(
      elements,
      getBudgetMonthDisplaySubCategory,
    );
    try {
      if (!formatCurrency(0)) throw new Error();
    } catch {
      errors.set('formatCurrency(0) failed. Check YNAB currencyFormatter', ['Budget']);
    }
    if (errors.size) {
      this.root.render(
        <section className="card tk-goal-diagnostics" role="status">
          <h2>Average Monthly Slack</h2>
          <strong>⚠️ Check YNAB data</strong>
          {[...errors].map(([message, names]) => (
            <div key={message}>
              <code>{message}</code>
              <div className="user-data">
                {names.slice(0, 3).join(', ')}
                {names.length > 3 && ' + ' + (names.length - 3) + ' more'}
              </div>
            </div>
          ))}
          <button type="button" onClick={() => this.addAverageMonthlyGoals()}>
            Check again
          </button>
        </section>,
      );
      return;
    }
    if (debt > 0 && !this.warnedAboutDebt) {
      console.warn('Average Monthly Goals: DEBT targets are unsupported and excluded.');
      this.warnedAboutDebt = true;
    }
    const saved = window.ynabToolKit.slackIncome;
    if (!validAmount(saved)) {
      this.root.render(
        <section className="card tk-goal-diagnostics">
          <h2>Average Monthly Slack</h2>
          <p>Set your income in Toolkit Settings → Budget → Add Average Monthly Goals.</p>
        </section>,
      );
      return;
    }
    this.root.render(this.createInspectorElement(goals, buffers, this.override ?? saved));
  }

  createInspectorElement(averageMonthlyGoals, totalBuffers, totalIncome) {
    const normalSlack = totalIncome - averageMonthlyGoals;
    const slackAfterRefill = normalSlack - totalBuffers;
    return (
      <InspectorCard
        title={this.override != null ? 'Average Monthly Slack (trial)' : 'Average Monthly Slack'}
        mainAmount={normalSlack}
        className="average-monthly-goals-card"
      >
        <div className="tk-slack-breakdown">
          <IncomeRow
            amount={totalIncome}
            temporary={this.override != null}
            onChange={(value) => {
              this.override = value;
              this.addAverageMonthlyGoals();
            }}
          />
          <BreakdownItem label="Average Monthly Goals" className="colorize-currency">
            <FormattedCurrency amount={-averageMonthlyGoals} />
          </BreakdownItem>
          <BreakdownItem label="Total Buffers" className="colorize-currency">
            <FormattedCurrency amount={-totalBuffers} />
          </BreakdownItem>
          <BreakdownItem
            label="Average Monthly Slack"
            className="colorize-currency tk-slack-result"
          >
            <FormattedCurrency amount={normalSlack} />
          </BreakdownItem>
          <BreakdownItem label="If refilling all buffers" className="colorize-currency">
            <FormattedCurrency amount={slackAfterRefill} />
          </BreakdownItem>
        </div>
      </InspectorCard>
    );
  }

  invoke() {
    this.addAverageMonthlyGoals();
  }

  observe(changedNodes) {
    if (!this.shouldInvoke()) {
      return;
    }

    if (
      [
        'budget-inspector-button',
        'budget-table-row',
        'budget-inspector-content',
        'is-checked',
      ].some((name) => changedNodes.has(name))
    ) {
      this.addAverageMonthlyGoals();
    }
  }
}
