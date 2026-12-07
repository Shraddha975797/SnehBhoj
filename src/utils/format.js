import i18n from '../i18n';

// Numbers and dates follow the chosen language. IDs are never translated.
const locale = () => (i18n.language === 'hi' ? 'hi-IN' : 'en-IN');
const missing = (value) => value === null || value === undefined || value === '' || Number.isNaN(value);

export function formatMinutes(minutes) {
  if (missing(minutes) || Number.isNaN(Number(minutes))) return '—';
  const value = Math.round(Number(minutes));
  const abs = Math.abs(value);
  if (abs < 60) return `${value} ${i18n.t('common.min')}`;
  return `${value < 0 ? '-' : ''}${Math.floor(abs / 60)}${i18n.t('common.hour')} ${abs % 60}${i18n.t('common.minute')}`;
}

export const formatPercent = (value) => (missing(value) ? '—' : `${Number(value).toFixed(1)}%`);

export function formatDate(value) {
  if (missing(value)) return '—';
  // a plain YYYY-MM-DD date must not shift with the time zone
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString(locale(), { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value) {
  if (missing(value)) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString(locale(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function todayISO() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export const orderLabel = (id) => `SB-${String(id).padStart(4, '0')}`;
