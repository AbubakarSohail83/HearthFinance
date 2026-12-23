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
// Input Validation Helpers
// =============================================================================

export function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function validatePositiveAmount(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 && num <= 1_000_000_000;
}

export function validateNonNegativeAmount(value) {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 && num <= 1_000_000_000;
}

export function sanitizeUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

export function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

/**
 * Resolves a default category regardless of whether its primary key is
 * a Postgres UUID (with `slug`) or a local demo ID (`cat_food`).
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
