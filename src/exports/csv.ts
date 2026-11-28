/**
 * CSV exports (RFC 4180). Unknown prices are written as empty cells with a
 * price_status column — never as 0. Cells that a spreadsheet would execute
 * as a formula (=, +, -, @, tab, CR) are prefixed with an apostrophe.
 */
import type { MasterLine } from './master';
import { CATEGORY_LABEL } from './master';

export function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const row = (cells: (string | number | null | undefined)[]) => cells.map(csvCell).join(',');

function table(header: string[], lines: MasterLine[], pick: (l: MasterLine) => (string | number | null)[]): string {
  return [row(header), ...lines.map((l) => row(pick(l)))].join('\r\n') + '\r\n';
}

const money = (n: number | null) => (n === null ? null : n.toFixed(2));

/** Everything still to buy or on order, with sourcing. */
export function purchasingCsv(lines: MasterLine[]): string {
  return table(
    ['category', 'item', 'manufacturer', 'model', 'sku', 'qty', 'unit', 'unit_price_usd', 'line_total_usd', 'price_status', 'price_verified_at', 'retailer', 'url', 'status', 'note'],
    lines.filter((l) => l.status !== 'have' && l.qty > 0),
    (l) => [CATEGORY_LABEL[l.category], l.label, l.manufacturer, l.model, l.sku, l.qty, l.unit, money(l.unitPrice), money(l.total), l.priceStatus, l.priceVerifiedAt, l.retailer, l.url, l.status, l.note ?? null],
  );
}

/** Every line and its purchase status. */
export function inventoryCsv(lines: MasterLine[]): string {
  return table(
    ['line_key', 'category', 'item', 'sku', 'qty', 'unit', 'status', 'quantity_basis'],
    lines,
    (l) => [l.key, CATEGORY_LABEL[l.category], l.label, l.sku, l.qty, l.unit, l.status, l.basis],
  );
}

/** Fabrication materials, hardware and installation consumables. */
export function materialsCsv(lines: MasterLine[]): string {
  return table(
    ['category', 'item', 'qty', 'unit', 'quantity_basis', 'note'],
    lines.filter((l) => l.category === 'fabrication' || l.category === 'hardware' || l.key.startsWith('cons:')),
    (l) => [CATEGORY_LABEL[l.category], l.label, l.qty, l.unit, l.basis, l.note ?? null],
  );
}
