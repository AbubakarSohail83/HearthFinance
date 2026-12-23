import { CURRENCIES } from '../config/constants.js';

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function getCurrencyMeta(code = 'SGD') {
  return CURRENCIES.find((c) => c.code === code) || CURRENCIES[0];
}

export function formatCurrency(amount, currency = 'SGD', options = {}) {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  const meta = getCurrencyMeta(currency);
  const { decimals, compact = false, showSign = false } = options;
  const isZeroDec = currency === 'JPY' || currency === 'PKR';
  const maxFrac = decimals !== undefined ? decimals : isZeroDec ? 0 : 2;
  const minFrac = decimals !== undefined ? decimals : isZeroDec ? 0 : (Math.abs(safe) >= 1000 && compact ? 0 : 2);

  if (compact && Math.abs(safe) >= 1000) {
    const abs = Math.abs(safe);
    const prefix = safe < 0 ? '-' : showSign && safe > 0 ? '+' : '';
    if (abs >= 1_000_000) {
      return `${prefix}${meta.symbol} ${(abs / 1_000_000).toFixed(1)}M`;
    }
    return `${prefix}${meta.symbol} ${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  }

  const formattedNum = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  });

  const sign = safe < 0 ? '-' : showSign && safe > 0 ? '+' : '';
  const needsSpace = meta.symbol.length > 1;
  return `${sign}${meta.symbol}${needsSpace ? ' ' : ''}${formattedNum}`;
}

export function formatNumber(amount, decimals = 0) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPercent(value, decimals = 1) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0%';
  return `${num.toFixed(decimals)}%`;
}

export function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthKeyFromDate(isoDate) {
  if (!isoDate || typeof isoDate !== 'string' || isoDate.length < 7) {
    return getTodayIso().slice(0, 7);
  }
  return isoDate.slice(0, 7);
}

export function parseMonthKey(monthKey) {
  const [y, m] = String(monthKey).split('-').map(Number);
  return {
    year: Number.isFinite(y) ? y : new Date().getFullYear(),
    month: Number.isFinite(m) && m >= 1 && m <= 12 ? m : new Date().getMonth() + 1,
  };
}

export function formatMonthLabel(monthKey, style = 'long') {
  const { year, month } = parseMonthKey(monthKey);
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString('en-US', {
    month: style === 'short' ? 'short' : 'long',
    year: style === 'month-only' ? undefined : 'numeric',
  });
}

export function getRecentMonthKeys(count = 6, anchorMonthKey = null) {
  const { year, month } = anchorMonthKey
    ? parseMonthKey(anchorMonthKey)
    : parseMonthKey(getTodayIso().slice(0, 7));

  const keys = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(year, month - 1 - i, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    keys.push(`${y}-${m}`);
  }
  return keys;
}

export function getDaysInMonth(monthKey) {
  const { year, month } = parseMonthKey(monthKey);
  return new Date(year, month, 0).getDate();
}

export function getDaysElapsedInMonth(monthKey) {
  const today = getTodayIso();
  const currentKey = today.slice(0, 7);
  const totalDays = getDaysInMonth(monthKey);
  if (monthKey === currentKey) {
    return Math.max(1, Number(today.slice(8, 10)));
  }
  if (monthKey < currentKey) {
    return totalDays;
  }
  return 1;
}

export function formatDateReadable(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateShort(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// =============================================================================
// Input Validation & Safe Form Helpers
// =============================================================================

export const MAX_MONETARY_AMOUNT = 1_000_000_000;

export function validateEmail(email) {
  const s = String(email || '').trim();
  return s.length >= 3 && s.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

export function validatePositiveAmount(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 && num <= MAX_MONETARY_AMOUNT;
}

export function validateNonNegativeAmount(value) {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 && num <= MAX_MONETARY_AMOUNT;
}

export function isValidIsoDate(val) {
  if (typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isValidHexColor(val) {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val);
}

export function sanitizeUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href.slice(0, 500);
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Prevents duplicate form submissions on double-click and guarantees submit
 * buttons are re-enabled even if an async network request fails.
 */
export async function withSubmitLock(formOrBtn, asyncFn) {
  const btn =
    formOrBtn?.tagName === 'BUTTON'
      ? formOrBtn
      : formOrBtn?.querySelector?.('button[type="submit"]');
  if (btn?.dataset.busy === '1') return;
  if (btn) {
    btn.dataset.busy = '1';
    btn.disabled = true;
  }
  try {
    return await asyncFn();
  } finally {
    if (btn && document.contains(btn)) {
      btn.dataset.busy = '';
      btn.disabled = false;
    }
  }
}

export function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

// =============================================================================
// Salary Month / Pay Cycle Helpers (Start Date -> End Date)
// =============================================================================

function toIsoDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoParts(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/**
 * Computes Start & End ISO dates for a given anchor month (`YYYY-MM`) and payday (`1..28`).
 * - payday === 1  -> 1st to last day of anchor month (e.g. 2026-12-01 -> 2026-12-31)
 * - payday > 1    -> payday of previous month to (payday - 1) of anchor month
 *                    (e.g. payday 25 in Dec 2026 -> 2026-11-25 -> 2026-12-24)
 */
export function computePaydayCycleDates(anchorMonthKey, payday = 1) {
  const { year, month } = parseMonthKey(anchorMonthKey);
  const safeDay = clamp(Math.round(Number(payday) || 1), 1, 28);

  if (safeDay === 1) {
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0);
    return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
  }

  const start = new Date(year, month - 2, safeDay);
  const end = new Date(year, month - 1, safeDay - 1);
  return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
}

/**
 * Resolves the active Salary Cycle (`startDate`, `endDate`, day counts & labels)
 * for the selected month. Supports both custom explicit Start/End dates (for the
 * current cycle) and recurring payday cycles when browsing other months.
 */
export function getActiveSalaryCycle(profile = {}, anchorMonthKey = null) {
  const todayIso = getTodayIso();
  const currentMonthKey = todayIso.slice(0, 7);
  const targetMonth = anchorMonthKey || currentMonthKey;
  const saved = profile?.allocatorDraft?.salaryCycle || {};
  const payday = clamp(Math.round(Number(saved.payday) || 1), 1, 28);

  let startDate;
  let endDate;
  let isCustomRange = false;

  if (
    targetMonth === currentMonthKey &&
    isValidIsoDate(saved.startDate) &&
    isValidIsoDate(saved.endDate) &&
    saved.endDate >= saved.startDate
  ) {
    startDate = saved.startDate;
    endDate = saved.endDate;
    isCustomRange = true;
  } else {
    const computed = computePaydayCycleDates(targetMonth, payday);
    startDate = computed.startDate;
    endDate = computed.endDate;
  }

  const startObj = parseIsoParts(startDate);
  const endObj = parseIsoParts(endDate);
  const todayObj = parseIsoParts(todayIso);
  const msPerDay = 86_400_000;

  const totalDays = Math.max(1, Math.round((endObj - startObj) / msPerDay) + 1);
  let daysElapsed;
  if (todayIso < startDate) {
    daysElapsed = 0;
  } else if (todayIso > endDate) {
    daysElapsed = totalDays;
  } else {
    daysElapsed = Math.max(1, Math.round((todayObj - startObj) / msPerDay) + 1);
  }
  const daysRemaining = Math.max(0, totalDays - daysElapsed);

  const shortLabel = `${formatDateShort(startDate)} – ${formatDateShort(endDate)}`;
  const fullLabel = `${formatDateShort(startDate)} – ${formatDateReadable(endDate)}`;

  return {
    startDate,
    endDate,
    payday,
    isCustomRange,
    totalDays,
    daysElapsed,
    daysRemaining,
    shortLabel,
    fullLabel,
  };
}

export function isDateInCycle(isoDate, cycle) {
  if (!isoDate || !cycle?.startDate || !cycle?.endDate) return false;
  return isoDate >= cycle.startDate && isoDate <= cycle.endDate;
}

/**
 * Resolves a default category cleanly by its stable `slug` (or fallback name).
 */
export function findCategoryBySlug(categories = [], slug, fallbackName = '') {
  if (!Array.isArray(categories)) return null;
  const targetName = String(fallbackName || '').trim().toLowerCase();
  return (
    categories.find((c) => c.slug === slug || c.id === slug) ||
    (targetName ? categories.find((c) => String(c.name || '').trim().toLowerCase() === targetName) : null) ||
    null
  );
}
