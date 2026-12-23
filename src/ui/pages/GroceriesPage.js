import { GROCERY_AISLES, PAYMENT_METHODS } from '../../config/constants.js';
import {
  clamp,
  escapeHtml,
  getCurrencyMeta,
  getTodayIso,
  isValidIsoDate,
  validatePositiveAmount,
  withSubmitLock,
} from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { tip } from '../../utils/tooltips.js';
import { store } from '../../state/store.js';

export function renderGroceriesPage(state) {
  const totalCount = state.groceries.length;
  const checkedItems = state.groceries.filter((g) => g.checked);
  const checkedCount = checkedItems.length;
  const remainingCount = totalCount - checkedCount;
  const pctDone = totalCount > 0 ? (checkedCount / totalCount) * 100 : 0;
  const groupByAisle = state.groceriesGroupByAisle !== false;

  // Group items by aisle
  const aisleMap = new Map();
  state.groceries.forEach((item) => {
    const key = item.aisle || 'Other';
    if (!aisleMap.has(key)) aisleMap.set(key, []);
    aisleMap.get(key).push(item);
  });

  // Sort within each group: unchecked first, checked below
  const sortBasket = (arr) =>
    [...arr].sort((a, b) => Number(a.checked) - Number(b.checked) || (a.createdAt < b.createdAt ? 1 : -1));

  const renderRow = (item) => `
    <div class="grocery-row ${item.checked ? 'is-checked' : ''}">
      <button type="button" class="grocery-check" data-groc-toggle="${escapeHtml(item.id)}" aria-label="Toggle ${escapeHtml(item.name)}" aria-pressed="${item.checked}">
        ${icon('check', 14)}
      </button>
      <div class="grocery-name">${escapeHtml(item.name)}</div>
      ${item.quantity ? `<span class="badge badge-neutral num">${escapeHtml(item.quantity)}</span>` : ''}
      ${!groupByAisle && item.aisle ? `<span class="badge badge-emerald" style="font-size:0.7rem;">${escapeHtml(item.aisle)}</span>` : ''}
      <button type="button" class="btn btn-ghost btn-icon-sm" style="color:var(--ink-muted);" data-groc-delete="${escapeHtml(item.id)}" title="Remove item">
        ${icon('x', 15)}
      </button>
    </div>
  `;

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Grocery Run List</h1>
        <p class="page-subtitle">Check items off aisle by aisle, then log your total receipt straight into the Food category.</p>
      </div>
      <div class="page-header-actions">
        ${
          checkedCount > 0
            ? `<button type="button" class="btn btn-secondary" id="groc-clear-checked">
                ${icon('trash', 15)} <span>Clear Checked (${checkedCount})</span>
              </button>`
            : ''
        }
        <button type="button" class="btn btn-primary" id="groc-log-trip">
          ${icon('receipt', 16)}
          <span>Log Trip to Food</span>
        </button>
      </div>
    </div>

    <!-- Fast Add Grocery Item -->
    <section class="card" style="margin-bottom:20px;">
      <form id="grocery-quick-form" class="grocery-quick-bar">
        <div class="field">
          <label for="groc-name">Item Name</label>
          <input class="input" id="groc-name" name="name" type="text" maxlength="100" placeholder="e.g. Organic eggs, baby spinach, oat milk..." required />
        </div>
        <div class="field">
          <label for="groc-qty">Quantity</label>
          <input class="input" id="groc-qty" name="quantity" type="text" maxlength="40" placeholder="e.g. 2 packs, 1 kg" />
        </div>
        <div class="field">
          <label for="groc-aisle">Aisle / Tag</label>
          <select class="select" id="groc-aisle" name="aisle">
            ${GROCERY_AISLES.map((a) => `<option value="${escapeHtml(a)}">${escapeHtml(a)}</option>`).join('')}
          </select>
        </div>
        <button type="submit" class="btn btn-primary" style="height:43px;">
          ${icon('plus', 16)} <span>Add</span>
        </button>
      </form>
    </section>

    <!-- Basket Progress & View Toggle -->
    <section class="card card-compact" style="margin-bottom:20px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:10px;">
          <strong class="num" style="font-size:0.95rem;">${checkedCount} of ${totalCount} in basket</strong>
          <span class="secondary num" style="font-size:0.82rem;">(${remainingCount} left to grab)</span>
          ${tip('Check items off as you shop, then click Log Trip to Food to record your total receipt into your Food budget in one click.')}
        </div>
        <div class="tabs">
          <button type="button" class="tab-btn ${groupByAisle ? 'active' : ''}" data-groc-group="true">By Aisle</button>
          <button type="button" class="tab-btn ${!groupByAisle ? 'active' : ''}" data-groc-group="false">Flat List</button>
        </div>
      </div>
      <div class="progress-track progress-track-sm">
        <div class="progress-fill" style="width:${clamp(pctDone, 0, 100)}%;"></div>
      </div>
    </section>

    ${
      totalCount === 0
        ? `
      <div class="empty-state">
        <div class="empty-state-icon">${icon('cart', 22)}</div>
        <h3>Your grocery basket is empty</h3>
        <p>Add ingredients above before heading to the supermarket. When you check out, log the total straight into Food.</p>
      </div>
    `
        : groupByAisle
        ? `
      <section>
        ${[...aisleMap.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([aisle, items]) => {
            const sorted = sortBasket(items);
            const doneInAisle = sorted.filter((i) => i.checked).length;
            return `
            <div class="grocery-aisle-group">
              <div class="grocery-aisle-title">
                <span>${escapeHtml(aisle)}</span>
                <span class="num">${doneInAisle}/${sorted.length}</span>
              </div>
              ${sorted.map(renderRow).join('')}
            </div>
          `;
          })
          .join('')}
      </section>
    `
        : `
      <section>
        ${sortBasket(state.groceries).map(renderRow).join('')}
      </section>
    `
    }
  `;
}

export function bindGroceriesEvents(root, state) {
  const form = root.querySelector('#grocery-quick-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const name = String(fd.get('name') || '').trim();
      const quantity = String(fd.get('quantity') || '').trim();
      const aisle = String(fd.get('aisle') || 'Produce');
      if (!name || name.length > 100) {
        store.toast('Grocery item name must be 1–100 characters.', 'error');
        return;
      }
      await withSubmitLock(form, async () => {
        try {
          await store.addGroceryItem({ name, quantity, aisle });
          requestAnimationFrame(() => {
            document.getElementById('groc-name')?.focus();
          });
        } catch (err) {
          store.toast(err.message || 'Could not add grocery item.', 'error');
        }
      });
    });
  }

  root.querySelectorAll('[data-groc-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = state.groceries.find((g) => g.id === btn.getAttribute('data-groc-toggle'));
      if (!item) return;
      try {
        await store.toggleGroceryItem(item);
      } catch (err) {
        store.toast(err.message || 'Could not update item.', 'error');
      }
    });
  });

  root.querySelectorAll('[data-groc-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await withSubmitLock(btn, async () => {
        try {
          await store.removeGroceryItem(btn.getAttribute('data-groc-delete'));
        } catch (err) {
          store.toast(err.message || 'Could not remove item.', 'error');
        }
      });
    });
  });

  root.querySelectorAll('[data-groc-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setState({ groceriesGroupByAisle: btn.getAttribute('data-groc-group') === 'true' }, 'page');
    });
  });

  root.querySelector('#groc-clear-checked')?.addEventListener('click', async (e) => {
    await withSubmitLock(e.currentTarget, async () => {
      try {
        await store.clearCheckedGroceries();
      } catch (err) {
        store.toast(err.message || 'Could not clear checked items.', 'error');
      }
    });
  });

  root.querySelector('#groc-log-trip')?.addEventListener('click', () => {
    store.openModal('grocery-log', null);
  });
}

// =============================================================================
// Log Grocery Trip Straight into Food Category Modal
// =============================================================================

export function renderGroceryLogModal(state) {
  const currency = state.profile?.currency || 'SGD';
  const curMeta = getCurrencyMeta(currency);
  const checkedCount = state.groceries.filter((g) => g.checked).length;
  const defaultNote =
    checkedCount > 0 ? `Grocery run (${checkedCount} items)` : 'Weekly grocery run';

  return `
    <div class="modal-backdrop" data-modal-backdrop="true">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="groc-log-title">
        <div class="modal-header">
          <div>
            <h2 class="modal-title" id="groc-log-title">Log Grocery Trip to Food</h2>
            <p class="secondary" style="font-size:0.85rem;margin-top:3px;">
              Records your supermarket receipt directly under the <strong>Food</strong> spending category.
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-icon-sm" data-action="close-modal" aria-label="Close">
            ${icon('x', 18)}
          </button>
        </div>

        <form id="groc-log-form" style="display:flex;flex-direction:column;gap:14px;">
          <div class="form-grid-2">
            <div class="field">
              <label for="gl-amount">Total Receipt Cost (${escapeHtml(currency)})</label>
              <div class="input-prefix-wrap">
                <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
                <input class="input num" id="gl-amount" name="amount" type="number" step="0.01" min="0.01" max="1000000000" placeholder="0.00" required autofocus />
              </div>
            </div>
            <div class="field">
              <label for="gl-date">Date</label>
              <input class="input num" id="gl-date" name="date" type="date" value="${escapeHtml(getTodayIso())}" required />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="gl-pm">Payment Method</label>
              <select class="select" id="gl-pm" name="paymentMethod">
                ${PAYMENT_METHODS.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="gl-note">Store / Note</label>
              <input class="input" id="gl-note" name="note" type="text" maxlength="300" value="${escapeHtml(defaultNote)}" />
            </div>
          </div>

          ${
            checkedCount > 0
              ? `
            <label style="display:flex;align-items:center;gap:10px;padding:12px 14px;background:var(--bg-subtle);border-radius:10px;cursor:pointer;font-size:0.86rem;">
              <input type="checkbox" name="clearChecked" checked style="width:17px;height:17px;accent-color:var(--accent);" />
              <span>Also clear the <strong>${checkedCount} checked item${checkedCount > 1 ? 's' : ''}</strong> from my grocery list</span>
            </label>
          `
              : ''
          }

          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">
              ${icon('check', 16)} <span>Save to Food</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function bindGroceryLogEvents(root) {
  const form = root.querySelector('#groc-log-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const amount = Number(fd.get('amount'));
      const date = String(fd.get('date') || getTodayIso());
      if (!validatePositiveAmount(amount)) {
        store.toast('Receipt total must be between 0.01 and 1,000,000,000.', 'error');
        return;
      }
      if (!isValidIsoDate(date)) {
        store.toast('Please choose a valid trip date.', 'error');
        return;
      }
      await withSubmitLock(form, async () => {
        try {
          await store.logGroceryTripToFood({
            amount,
            date,
            paymentMethod: String(fd.get('paymentMethod') || 'Card'),
            note: String(fd.get('note') || 'Grocery run').trim(),
            clearChecked: fd.get('clearChecked') === 'on',
          });
          store.closeModal();
        } catch (err) {
          store.toast(err.message || 'Could not log grocery trip.', 'error');
        }
      });
    });
  }
}
