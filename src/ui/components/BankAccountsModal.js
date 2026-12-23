import { BANK_ACCOUNT_TYPES } from '../../config/constants.js';
import {
  escapeHtml,
  generateId,
  getCurrencyMeta,
  validateNonNegativeAmount,
  withSubmitLock,
} from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { tip } from '../../utils/tooltips.js';
import { store } from '../../state/store.js';

let draftAccounts = null;

export function resetBankModalDraft() {
  draftAccounts = null;
}

export function renderBankAccountsModal(state) {
  const currency = state.profile?.currency || 'SGD';
  const curMeta = getCurrencyMeta(currency);
  if (!draftAccounts) {
    draftAccounts = store.getBankAccounts().map((a) => ({ ...a }));
  }

  return `
    <div class="modal-backdrop" data-modal-backdrop="true">
      <div class="modal-panel modal-panel-lg" role="dialog" aria-modal="true" aria-labelledby="bank-modal-title">
        <div class="modal-header">
          <div>
            <h2 class="modal-title" id="bank-modal-title">Manage Bank Accounts &amp; Balances</h2>
            <p class="secondary" style="font-size:0.85rem;margin-top:3px;">
              Keep a clear snapshot of what sits in checking, emergency savings, investments, and locked retirement funds.
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-icon-sm" data-action="close-modal" aria-label="Close">
            ${icon('x', 18)}
          </button>
        </div>

        <form id="bank-accounts-form" style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;flex-direction:column;gap:10px;max-height:360px;overflow-y:auto;padding-right:4px;" id="bank-rows-container">
            ${draftAccounts
              .map(
                (acc, idx) => `
              <div class="card-tinted" style="display:grid;grid-template-columns:1.3fr 1.1fr 1fr auto;gap:10px;align-items:end;padding:12px 14px;" data-bank-idx="${idx}">
                <div class="field">
                  <label>Account Name</label>
                  <input class="input" data-bank-field="name" data-idx="${idx}" type="text" maxlength="60" value="${escapeHtml(acc.name)}" placeholder="e.g. DBS Multiplier" required />
                </div>
                <div class="field">
                  <label>Type ${tip('Checking & Savings count toward your Liquid Emergency Runway. Investments & Locked PF count toward Total Wealth.')}</label>
                  <select class="select" data-bank-field="type" data-idx="${idx}">
                    ${BANK_ACCOUNT_TYPES.map(
                      (t) => `<option value="${t.id}" ${acc.type === t.id ? 'selected' : ''}>${escapeHtml(t.label)}</option>`
                    ).join('')}
                  </select>
                </div>
                <div class="field">
                  <label>Balance (${escapeHtml(currency)})</label>
                  <div class="input-prefix-wrap">
                    <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
                    <input class="input num" data-bank-field="balance" data-idx="${idx}" type="number" min="0" max="1000000000" step="10" value="${escapeHtml(acc.balance)}" />
                  </div>
                </div>
                <button type="button" class="btn btn-ghost btn-icon-sm" style="color:var(--terracotta);margin-bottom:4px;" data-bank-remove="${idx}" title="Remove account">
                  ${icon('trash', 15)}
                </button>
              </div>
            `
              )
              .join('')}
          </div>

          <div>
            <button type="button" class="btn btn-secondary btn-sm" id="bank-add-row">
              ${icon('plus', 15)} <span>Add Another Account</span>
            </button>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Balances</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function bindBankAccountsModalEvents(root) {
  const syncFromInputs = () => {
    root.querySelectorAll('[data-bank-field]').forEach((el) => {
      const idx = Number(el.getAttribute('data-idx'));
      const field = el.getAttribute('data-bank-field');
      if (!draftAccounts?.[idx]) return;
      draftAccounts[idx][field] = field === 'balance' ? Math.max(0, Number(el.value) || 0) : el.value;
    });
  };

  root.querySelectorAll('[data-bank-field]').forEach((el) => {
    el.addEventListener('change', syncFromInputs);
  });

  root.querySelector('#bank-add-row')?.addEventListener('click', () => {
    syncFromInputs();
    draftAccounts.push({
      id: generateId('bank'),
      name: 'New Account',
      type: 'savings',
      balance: 0,
    });
    store.notify('modal');
  });

  root.querySelectorAll('[data-bank-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncFromInputs();
      const idx = Number(btn.getAttribute('data-bank-remove'));
      if (draftAccounts.length <= 1) {
        store.toast('Keep at least one account row.', 'info');
        return;
      }
      draftAccounts.splice(idx, 1);
      store.notify('modal');
    });
  });

  const form = root.querySelector('#bank-accounts-form');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    syncFromInputs();
    for (const acc of draftAccounts) {
      if (!String(acc.name || '').trim()) {
        store.toast('Each bank account needs a name.', 'error');
        return;
      }
      if (!validateNonNegativeAmount(acc.balance)) {
        store.toast(`Balance for "${acc.name}" must be between 0 and 1,000,000,000.`, 'error');
        return;
      }
    }
    const cleaned = draftAccounts.map((a) => ({
      ...a,
      name: String(a.name || '').trim().slice(0, 60) || 'Account',
      balance: Math.round(Number(a.balance || 0) * 100) / 100,
    }));
    await withSubmitLock(form, async () => {
      try {
        await store.saveBankAccounts(cleaned);
        resetBankModalDraft();
        store.closeModal();
      } catch (err) {
        store.toast(err.message || 'Could not save bank balances.', 'error');
      }
    });
  });
}
