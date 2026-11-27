'use client';
import { useEffect, useState } from 'react';
import { fromMm, toMm, type LengthUnit } from '@/engine';

export function Section({ title, children, right, id }: { title: string; children: React.ReactNode; right?: React.ReactNode; id?: string }) {
  return (
    <section id={id} tabIndex={id ? -1 : undefined} className="rounded-lg border border-line bg-panel p-4 outline-none">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-aqua">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

interface NumberFieldProps {
  id?: string;
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  suffix?: string;
  step?: number;
  min?: number;
  allowEmpty?: boolean;
  hint?: string;
}

/** Text-backed number input: keeps what the user is typing, commits valid numbers. */
export function NumberField({ id, label, value, onChange, suffix, step = 1, min = 0, allowEmpty, hint }: NumberFieldProps) {
  const [text, setText] = useState(value === null ? '' : String(round(value)));
  useEffect(() => {
    const parsed = text === '' ? null : Number(text);
    if (parsed !== value && !(parsed !== null && value !== null && Math.abs(parsed - value) < 1e-6)) {
      setText(value === null ? '' : String(round(value)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const invalid = text !== '' && (!Number.isFinite(Number(text)) || Number(text) < min);
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-muted">{label}</span>
      <div className={`flex items-center rounded border bg-ink ${invalid ? 'border-orange' : 'border-line'} focus-within:border-teal`}>
        <input
          id={id}
          inputMode="decimal"
          aria-invalid={invalid || undefined}
          className="num w-full bg-transparent px-2 py-1.5 text-sm outline-none"
          value={text}
          step={step}
          placeholder={allowEmpty ? 'not measured' : undefined}
          onChange={(e) => {
            const t = e.target.value;
            setText(t);
            if (t === '' && allowEmpty) return onChange(null);
            const n = Number(t);
            if (t !== '' && Number.isFinite(n) && n >= min) onChange(n);
          }}
        />
        {suffix && <span className="pr-2 text-xs text-neutral-500">{suffix}</span>}
      </div>
      {hint && <span className="mt-1 block text-[11px] text-neutral-500">{hint}</span>}
    </label>
  );
}

/** Length field: stores millimetres, shows the display unit. */
export function LengthField({
  id, label, valueMm, onChange, unit, allowEmpty, hint,
}: { id?: string; label: string; valueMm: number | null; onChange: (mm: number | null) => void; unit: LengthUnit; allowEmpty?: boolean; hint?: string }) {
  return (
    <NumberField
      id={id}
      label={label}
      value={valueMm === null ? null : fromMm(valueMm, unit)}
      onChange={(v) => onChange(v === null ? null : toMm(v, unit))}
      suffix={unit}
      step={unit === 'in' ? 0.125 : 1}
      min={0}
      allowEmpty={allowEmpty}
      hint={hint}
    />
  );
}

export function Segmented<T extends string>({ id, value, options, onChange, label }: { id?: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div>
      {label && <span className="mb-1 block text-xs text-muted">{label}</span>}
      <div id={id} tabIndex={id ? -1 : undefined} className="inline-flex flex-wrap rounded border border-line bg-ink p-0.5 outline-none" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            onClick={() => onChange(o.value)}
            className={`rounded px-2.5 py-1 text-xs transition ${o.value === value ? 'bg-teal font-semibold text-white' : 'text-neutral-300 hover:text-white'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Stat({ label, value, tone = 'default', sub }: { label: string; value: string; tone?: 'default' | 'good' | 'bad' | 'warn'; sub?: string }) {
  const color = tone === 'good' ? 'text-aqua' : tone === 'bad' ? 'text-red-400' : tone === 'warn' ? 'text-orange' : 'text-white';
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-neutral-500">{label}</div>
      <div className={`num text-lg font-semibold ${color}`}>{value}</div>
      {sub && <div className="text-[11px] text-neutral-500">{sub}</div>}
    </div>
  );
}

function round(n: number) {
  return Math.round(n * 1000) / 1000;
}
