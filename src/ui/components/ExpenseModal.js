import { PAYMENT_METHODS } from '../../config/constants.js';
import {
  escapeHtml,
  getCurrencyMeta,
  getTodayIso,
  isValidIsoDate,
  validatePositiveAmount,
  withSubmitLock,
} from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { store } from '../../state/store.js';

export function renderExpenseModal(state) {
  const editing = state.modal?.payload || null;
  const currency = state.profile?.currency || 'SGD';
  const curMeta = getCurrencyMeta(currency);
  const categories = state.categories.filter((c) => c.type !== 'income');

  const amount = editing ? editing.amount : '';
  const categoryId = editing ? editing.categoryId : categories[0]?.id || '';
  const date = editing ? editing.date : getTodayIso();
  const paymentMethod = editing ? editing.paymentMethod : PAYMENT_METHODS[0];
  const note = editing ? editing.note || '' : '';

  return `
    <div class="modal-backdrop" data-modal-backdrop="true">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="expense-modal-title">
        <div class="modal-header">
          <div>
            <h2 class="modal-title" id="expense-modal-title">${editing ? 'Edit Expense' : 'Log Daily Expense'}</h2>
            <p class="secondary" style="font-size:0.85rem;margin-top:3px;">
              ${editing ? 'Update transaction details below.' : 'Quickly record a purchase in seconds.'}
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-icon-sm" data-action="close-modal" aria-label="Close">
            ${icon('x', 18)}
          </button>
        </div>

        <form id="expense-modal-form" style="display:flex;flex-direction:column;gap:15px;">
          <div class="form-grid-2">
            <div class="field">
              <label for="modal-exp-amount">Amount (${escapeHtml(currency)})</label>
              <div class="input-prefix-wrap">
                <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
                <input class="input num" id="modal-exp-amount" name="amount" type="number" step="0.01" min="0.01" max="1000000000" placeholder="0.00" value="${escapeHtml(amount)}" required autofocus />
              </div>
            </div>

            <div class="field">
              <label for="modal-exp-date">Date</label>
              <input class="input num" id="modal-exp-date" name="date" type="date" value="${escapeHtml(date)}" required />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="modal-exp-cat">Category</label>
              <select class="select" id="modal-exp-cat" name="categoryId" required>
                ${categories
                  .map(
                    (c) => `<option value="${escapeHtml(c.id)}" ${c.id === categoryId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div class="field">
              <label for="modal-exp-pay">Payment Method</label>
              <select class="select" id="modal-exp-pay" name="paymentMethod">
                ${PAYMENT_METHODS.map(
                  (m) => `<option value="${escapeHtml(m)}" ${m === paymentMethod ? 'selected' : ''}>${escapeHtml(m)}</option>`
                ).join('')}
              </select>
            </div>
          </div>

          <div class="field">
            <label for="modal-exp-note">Note (optional)</label>
            <input class="input" id="modal-exp-note" name="note" type="text" maxlength="300" placeholder="e.g. Fresh produce at market, dish soap, coffee" value="${escapeHtml(note)}" />
          </div>

          <div class="modal-footer" style="justify-content:space-between;">
            <div>
              ${
                editing
                  ? `<button type="button" class="btn btn-danger btn-sm" id="modal-exp-delete">${icon('trash', 15)} Delete</button>`
                  : ''
              }
            </div>
            <div style="display:flex;gap:10px;">
              <button type="button" class="btn btn-secondary" data-action="close-modal">Cancel</button>
              <button type="submit" class="btn btn-primary">${editing ? 'Save Changes' : 'Save Expense'}</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function bindExpenseModalEvents(root, state) {
  const editing = state.modal?.payload || null;
  const form = root.querySelector('#expense-modal-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const amount = Number(fd.get('amount'));
      const categoryId = String(fd.get('categoryId') || '');
      const date = String(fd.get('date') || getTodayIso());
      const paymentMethod = String(fd.get('paymentMethod') || 'Card');
      const note = String(fd.get('note') || '').trim();

      if (!validatePositiveAmount(amount)) {
        store.toast('Please enter an amount between 0.01 and 1,000,000,000.', 'error');
        return;
      }
      if (!isValidIsoDate(date)) {
        store.toast('Please select a valid date.', 'error');
        return;
      }

      await withSubmitLock(form, async () => {
        try {
          if (editing) {
            await store.editExpense(editing.id, { amount, categoryId, date, paymentMethod, note });
            store.toast('Expense updated.');
          } else {
            await store.addExpense({ amount, categoryId, date, paymentMethod, note });
            store.toast('Expense logged.');
          }
          store.closeModal();
        } catch (err) {
          store.toast(err.message || 'Could not save expense.', 'error');
        }
      });
    });
  }

  const delBtn = root.querySelector('#modal-exp-delete');
  if (delBtn && editing) {
    delBtn.addEventListener('click', async () => {
      await withSubmitLock(delBtn, async () => {
        try {
          await store.removeExpense(editing.id);
          store.closeModal();
        } catch (err) {
          store.toast(err.message || 'Could not delete expense.', 'error');
        }
      });
    });
  }
}
