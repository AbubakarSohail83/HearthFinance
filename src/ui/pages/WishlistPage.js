import { PAYMENT_METHODS } from '../../config/constants.js';
import {
  escapeHtml,
  findCategoryBySlug,
  formatCurrency,
  formatDateReadable,
  getCurrencyMeta,
  getTodayIso,
  isValidIsoDate,
  sanitizeUrl,
  validateNonNegativeAmount,
  validatePositiveAmount,
  withSubmitLock,
} from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { tip } from '../../utils/tooltips.js';
import { store } from '../../state/store.js';

let wishFormOpen = false;
let editingWishId = null;

const PRIORITY_META = {
  high: { label: 'High Priority', cls: 'badge-terracotta' },
  medium: { label: 'Medium', cls: 'badge-amber' },
  low: { label: 'Low', cls: 'badge-neutral' },
};

export function renderWishlistPage(state) {
  const currency = state.profile?.currency || 'SGD';
  const curMeta = getCurrencyMeta(currency);
  const categories = state.categories.filter((c) => c.type !== 'income');
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const defaultShoppingId =
    findCategoryBySlug(categories, 'cat_shopping', 'Shopping')?.id || categories[0]?.id || '';

  const pending = state.wishlist.filter((w) => w.status === 'pending');
  const bought = state.wishlist.filter((w) => w.status === 'bought');
  const pendingTotal = pending.reduce((s, w) => s + (Number(w.estimatedPrice) || 0), 0);
  const highPriorityTotal = pending
    .filter((w) => w.priority === 'high')
    .reduce((s, w) => s + (Number(w.estimatedPrice) || 0), 0);

  const statusFilter = state.wishlistFilterStatus || 'pending';
  const prioFilter = state.wishlistFilterPriority || 'all';

  const visible = state.wishlist.filter((w) => {
    if (statusFilter !== 'all' && w.status !== statusFilter) return false;
    if (prioFilter !== 'all' && w.priority !== prioFilter) return false;
    return true;
  });

  const editingItem = editingWishId ? state.wishlist.find((w) => w.id === editingWishId) : null;

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Things to Buy</h1>
        <p class="page-subtitle">Park planned purchases thoughtfully, then mark bought and convert to an expense in one click.</p>
      </div>
      <div class="page-header-actions">
        <button type="button" class="btn btn-primary" id="wish-toggle-form">
          ${icon(wishFormOpen ? 'x' : 'plus', 16)}
          <span>${wishFormOpen ? 'Close Form' : 'Add Wishlist Item'}</span>
        </button>
      </div>
    </div>

    <!-- Summary Strip -->
    <section class="insights-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
      <div class="card insight-card">
        <div class="section-label">Pending Wishlist ${tip('Total estimated cost of items you plan to buy later—parking items here helps avoid impulse purchases.')}</div>
        <div class="insight-card-val num">${formatCurrency(pendingTotal, currency, { decimals: 0 })}</div>
        <div class="insight-card-sub num">${pending.length} planned ${pending.length === 1 ? 'item' : 'items'}</div>
      </div>
      <div class="card insight-card">
        <div class="section-label">High Priority Queue ${tip('Items marked High Priority so you know how much cash to set aside first.')}</div>
        <div class="insight-card-val num" style="color:var(--terracotta);">${formatCurrency(highPriorityTotal, currency, { decimals: 0 })}</div>
        <div class="insight-card-sub num">${pending.filter((w) => w.priority === 'high').length} high-priority items</div>
      </div>
      <div class="card insight-card">
        <div class="section-label">Purchased Archive ${tip('Items you marked bought—including any converted directly into a Daily Expense.')}</div>
        <div class="insight-card-val num" style="color:var(--accent-ink);">${bought.length}</div>
        <div class="insight-card-sub">Completed items tracked</div>
      </div>
    </section>

    ${
      wishFormOpen
        ? `
      <section class="card" style="margin-bottom:20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
          <h2 class="section-title">${editingItem ? 'Edit Wishlist Item' : 'Add New Item to Buy'}</h2>
        </div>
        <form id="wish-item-form" style="display:flex;flex-direction:column;gap:14px;">
          <div class="form-grid-3">
            <div class="field">
              <label for="wish-name">Item Name</label>
              <input class="input" id="wish-name" name="name" type="text" maxlength="120" placeholder="e.g. Standing desk mat, espresso grinder" value="${escapeHtml(editingItem?.name || '')}" required />
            </div>
            <div class="field">
              <label for="wish-price">Estimated Price (${escapeHtml(currency)})</label>
              <div class="input-prefix-wrap">
                <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
                <input class="input num" id="wish-price" name="estimatedPrice" type="number" step="0.01" min="0" max="1000000000" placeholder="0.00" value="${escapeHtml(editingItem?.estimatedPrice ?? '')}" required />
              </div>
            </div>
            <div class="field">
              <label for="wish-priority">Priority</label>
              <select class="select" id="wish-priority" name="priority">
                <option value="high" ${editingItem?.priority === 'high' ? 'selected' : ''}>High Priority</option>
                <option value="medium" ${!editingItem || editingItem.priority === 'medium' ? 'selected' : ''}>Medium Priority</option>
                <option value="low" ${editingItem?.priority === 'low' ? 'selected' : ''}>Low Priority</option>
              </select>
            </div>
          </div>

          <div class="form-grid-3">
            <div class="field">
              <label for="wish-cat">Default Expense Category</label>
              <select class="select" id="wish-cat" name="targetCategoryId">
                ${categories
                  .map(
                    (c) =>
                      `<option value="${escapeHtml(c.id)}" ${
                        (editingItem?.targetCategoryId || defaultShoppingId) === c.id ? 'selected' : ''
                      }>${escapeHtml(c.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label for="wish-url">Product Link (optional)</label>
              <input class="input" id="wish-url" name="url" type="text" inputmode="url" maxlength="500" placeholder="https://example.com/item" value="${escapeHtml(editingItem?.url || '')}" />
            </div>
            <div class="field">
              <label for="wish-notes">Note / Why Buy (optional)</label>
              <input class="input" id="wish-notes" name="notes" type="text" maxlength="400" placeholder="e.g. Wait for seasonal sale" value="${escapeHtml(editingItem?.notes || '')}" />
            </div>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="wish-cancel-form">Cancel</button>
            <button type="submit" class="btn btn-primary">${editingItem ? 'Update Item' : 'Save to Wishlist'}</button>
          </div>
        </form>
      </section>
    `
        : ''
    }

    <!-- Filter Controls -->
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;flex-wrap:wrap;">
      <div class="tabs" role="tablist">
        <button type="button" class="tab-btn ${statusFilter === 'pending' ? 'active' : ''}" data-wish-status="pending">
          Pending (${pending.length})
        </button>
        <button type="button" class="tab-btn ${statusFilter === 'bought' ? 'active' : ''}" data-wish-status="bought">
          Bought (${bought.length})
        </button>
        <button type="button" class="tab-btn ${statusFilter === 'all' ? 'active' : ''}" data-wish-status="all">
          All (${state.wishlist.length})
        </button>
      </div>

      <select class="select" id="wish-prio-filter" style="width:auto;min-width:155px;" aria-label="Filter by priority">
        <option value="all" ${prioFilter === 'all' ? 'selected' : ''}>All Priorities</option>
        <option value="high" ${prioFilter === 'high' ? 'selected' : ''}>High Priority</option>
        <option value="medium" ${prioFilter === 'medium' ? 'selected' : ''}>Medium Priority</option>
        <option value="low" ${prioFilter === 'low' ? 'selected' : ''}>Low Priority</option>
      </select>
    </div>

    ${
      visible.length === 0
        ? `
      <div class="empty-state">
        <div class="empty-state-icon">${icon('bookmark', 22)}</div>
        <h3>${statusFilter === 'bought' ? 'No purchased items yet' : 'Your wishlist is clear'}</h3>
        <p>${
          statusFilter === 'bought'
            ? 'Items you mark as bought will appear here with a record of any linked expense.'
            : 'Add planned purchases here instead of impulse-buying, then convert them to expenses when ready.'
        }</p>
        ${statusFilter !== 'bought' ? '<button type="button" class="btn btn-primary btn-sm" id="wish-empty-add">Add First Item</button>' : ''}
      </div>
    `
        : `
      <section class="wishlist-grid">
        ${visible
          .map((item) => {
            const pMeta = PRIORITY_META[item.priority] || PRIORITY_META.medium;
            const cat = catMap.get(item.targetCategoryId) || { name: 'Shopping', color: '#7C4B63' };
            const safeLink = sanitizeUrl(item.url);
            const isBought = item.status === 'bought';

            return `
            <article class="card wish-card ${isBought ? 'is-bought' : ''}">
              <div>
                <div class="wish-card-head">
                  <div>
                    <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-bottom:6px;">
                      <span class="badge ${pMeta.cls}">${pMeta.label}</span>
                      <span class="badge badge-neutral">${escapeHtml(cat.name)}</span>
                      ${isBought ? '<span class="badge badge-emerald">Purchased</span>' : ''}
                      ${item.linkedExpenseId ? '<span class="badge badge-amber">Logged as Expense</span>' : ''}
                    </div>
                    <h3 style="font-size:1.05rem;font-weight:600;${isBought ? 'text-decoration:line-through;color:var(--ink-muted);' : ''}">
                      ${escapeHtml(item.name)}
                    </h3>
                  </div>
                  <div class="wish-price num">${formatCurrency(item.estimatedPrice, currency, { decimals: 0 })}</div>
                </div>

                ${
                  item.notes
                    ? `<p class="secondary" style="font-size:0.85rem;margin-top:8px;line-height:1.5;">${escapeHtml(item.notes)}</p>`
                    : ''
                }

                <div style="display:flex;align-items:center;gap:12px;margin-top:10px;font-size:0.77rem;color:var(--ink-muted);flex-wrap:wrap;">
                  ${
                    safeLink
                      ? `<a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:4px;font-weight:600;">
                          View Link ${icon('externalLink', 13)}
                        </a>`
                      : ''
                  }
                  ${
                    isBought && item.purchasedAt
                      ? `<span>Bought ${escapeHtml(formatDateReadable(item.purchasedAt.slice(0, 10)))}</span>`
                      : ''
                  }
                </div>
              </div>

              <div class="wish-actions">
                ${
                  isBought
                    ? `<button type="button" class="btn btn-secondary btn-sm" data-wish-reopen="${escapeHtml(item.id)}">Move back to Pending</button>`
                    : `<button type="button" class="btn btn-primary btn-sm" data-wish-buy="${escapeHtml(item.id)}">
                        ${icon('check', 15)} <span>Mark Bought</span>
                      </button>`
                }
                <div style="display:flex;gap:4px;">
                  <button type="button" class="btn btn-ghost btn-icon-sm" data-wish-edit="${escapeHtml(item.id)}" title="Edit item">
                    ${icon('edit', 15)}
                  </button>
                  <button type="button" class="btn btn-ghost btn-icon-sm" style="color:var(--terracotta);" data-wish-delete="${escapeHtml(item.id)}" title="Delete item">
                    ${icon('trash', 15)}
                  </button>
                </div>
              </div>
            </article>
          `;
          })
          .join('')}
      </section>
    `
    }
  `;
}

export function bindWishlistEvents(root, state) {
  root.querySelector('#wish-toggle-form')?.addEventListener('click', () => {
    wishFormOpen = !wishFormOpen;
    if (!wishFormOpen) editingWishId = null;
    store.notify();
  });

  root.querySelector('#wish-empty-add')?.addEventListener('click', () => {
    wishFormOpen = true;
    editingWishId = null;
    store.notify();
  });

  root.querySelector('#wish-cancel-form')?.addEventListener('click', () => {
    wishFormOpen = false;
    editingWishId = null;
    store.notify();
  });

  const form = root.querySelector('#wish-item-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const name = String(fd.get('name') || '').trim();
      const estimatedPrice = Number(fd.get('estimatedPrice') || 0);
      const priority = String(fd.get('priority') || 'medium');
      const targetCategoryId =
        String(fd.get('targetCategoryId') || '') ||
        findCategoryBySlug(state.categories, 'cat_shopping', 'Shopping')?.id ||
        null;
      const rawUrl = String(fd.get('url') || '').trim();
      const url = sanitizeUrl(rawUrl);
      const notes = String(fd.get('notes') || '').trim();

      if (!name || name.length > 120) {
        store.toast('Item name must be between 1 and 120 characters.', 'error');
        return;
      }
      if (!validateNonNegativeAmount(estimatedPrice)) {
        store.toast('Estimated price must be between 0 and 1,000,000,000.', 'error');
        return;
      }
      if (rawUrl && !url) {
        store.toast('Please enter a valid http:// or https:// link (or leave blank).', 'error');
        return;
      }

      await withSubmitLock(form, async () => {
        try {
          if (editingWishId) {
            await store.editWishlistItem(editingWishId, {
              name,
              estimatedPrice,
              priority,
              targetCategoryId,
              url,
              notes,
            });
            store.toast('Wishlist item updated.');
          } else {
            await store.addWishlistItem({
              name,
              estimatedPrice,
              priority,
              targetCategoryId,
              url,
              notes,
            });
          }
          wishFormOpen = false;
          editingWishId = null;
          store.notify('page');
        } catch (err) {
          store.toast(err.message || 'Could not save wishlist item.', 'error');
        }
      });
    });
  }

  root.querySelectorAll('[data-wish-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setState({ wishlistFilterStatus: btn.getAttribute('data-wish-status') });
    });
  });

  root.querySelector('#wish-prio-filter')?.addEventListener('change', (e) => {
    store.setState({ wishlistFilterPriority: e.target.value });
  });

  root.querySelectorAll('[data-wish-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      editingWishId = btn.getAttribute('data-wish-edit');
      wishFormOpen = true;
      store.notify();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  root.querySelectorAll('[data-wish-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await withSubmitLock(btn, async () => {
        try {
          await store.removeWishlistItem(btn.getAttribute('data-wish-delete'));
        } catch (err) {
          store.toast(err.message || 'Could not delete item.', 'error');
        }
      });
    });
  });

  root.querySelectorAll('[data-wish-reopen]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await withSubmitLock(btn, async () => {
        try {
          await store.editWishlistItem(btn.getAttribute('data-wish-reopen'), {
            status: 'pending',
            purchasedAt: null,
          });
          store.toast('Moved item back to Pending.', 'info');
        } catch (err) {
          store.toast(err.message || 'Could not update item.', 'error');
        }
      });
    });
  });

  root.querySelectorAll('[data-wish-buy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = state.wishlist.find((w) => w.id === btn.getAttribute('data-wish-buy'));
      if (item) store.openModal('wishlist-convert', item);
    });
  });
}

// =============================================================================
// Convert Wishlist Item to Daily Expense Modal
// =============================================================================

export function renderWishlistConvertModal(state) {
  const item = state.modal?.payload;
  if (!item) return '';
  const currency = state.profile?.currency || 'SGD';
  const curMeta = getCurrencyMeta(currency);
  const categories = state.categories.filter((c) => c.type !== 'income');
  const defaultShoppingId =
    findCategoryBySlug(categories, 'cat_shopping', 'Shopping')?.id || categories[0]?.id || '';

  return `
    <div class="modal-backdrop" data-modal-backdrop="true">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="wish-buy-title">
        <div class="modal-header">
          <div>
            <h2 class="modal-title" id="wish-buy-title">Mark as Purchased</h2>
            <p class="secondary" style="font-size:0.85rem;margin-top:3px;">
              Convert <strong>${escapeHtml(item.name)}</strong> directly into a Daily Expense, or just check it off your wishlist.
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-icon-sm" data-action="close-modal" aria-label="Close">
            ${icon('x', 18)}
          </button>
        </div>

        <form id="wish-convert-form" style="display:flex;flex-direction:column;gap:14px;">
          <div class="form-grid-2">
            <div class="field">
              <label for="wc-amount">Final Price Paid (${escapeHtml(currency)})</label>
              <div class="input-prefix-wrap">
                <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
                <input class="input num" id="wc-amount" name="finalAmount" type="number" step="0.01" min="0.01" max="1000000000" value="${escapeHtml(item.estimatedPrice || '')}" required />
              </div>
            </div>
            <div class="field">
              <label for="wc-date">Purchase Date</label>
              <input class="input num" id="wc-date" name="date" type="date" value="${escapeHtml(getTodayIso())}" required />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="wc-cat">Expense Category</label>
              <select class="select" id="wc-cat" name="categoryId">
                ${categories
                  .map(
                    (c) =>
                      `<option value="${escapeHtml(c.id)}" ${
                        (item.targetCategoryId || defaultShoppingId) === c.id ? 'selected' : ''
                      }>${escapeHtml(c.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label for="wc-pm">Payment Method</label>
              <select class="select" id="wc-pm" name="paymentMethod">
                ${PAYMENT_METHODS.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="field">
            <label for="wc-note">Expense Note</label>
            <input class="input" id="wc-note" name="note" type="text" maxlength="300" value="${escapeHtml(item.name)}" />
          </div>

          <div class="modal-footer" style="justify-content:space-between;flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="wc-mark-only">Just Mark Bought</button>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button>
              <button type="submit" class="btn btn-primary">
                ${icon('check', 16)} <span>Bought &amp; Log Expense</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function bindWishlistConvertEvents(root, state) {
  const item = state.modal?.payload;
  if (!item) return;

  root.querySelector('#wc-mark-only')?.addEventListener('click', async (e) => {
    await withSubmitLock(e.currentTarget, async () => {
      try {
        await store.purchaseWishlistItem(item, { convertToExpense: false });
        store.closeModal();
      } catch (err) {
        store.toast(err.message || 'Could not mark item as bought.', 'error');
      }
    });
  });

  const form = root.querySelector('#wish-convert-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const finalAmount = Number(fd.get('finalAmount'));
      const date = String(fd.get('date') || getTodayIso());
      if (!validatePositiveAmount(finalAmount)) {
        store.toast('Final price must be between 0.01 and 1,000,000,000.', 'error');
        return;
      }
      if (!isValidIsoDate(date)) {
        store.toast('Please choose a valid purchase date.', 'error');
        return;
      }
      await withSubmitLock(form, async () => {
        try {
          await store.purchaseWishlistItem(item, {
            convertToExpense: true,
            finalAmount,
            categoryId:
              String(fd.get('categoryId') || '') ||
              findCategoryBySlug(state.categories, 'cat_shopping', 'Shopping')?.id ||
              null,
            date,
            paymentMethod: String(fd.get('paymentMethod') || 'Card'),
            note: String(fd.get('note') || item.name).trim(),
          });
          store.closeModal();
        } catch (err) {
          store.toast(err.message || 'Could not convert wishlist item.', 'error');
        }
      });
    });
  }
}
