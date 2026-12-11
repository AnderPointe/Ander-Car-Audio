'use client';
import { useCallback, useEffect, useRef } from 'react';
import { createLatestGate } from '@/engine';
import type { Rack } from '@/store/schema';
import type { RackAnalysis } from './analyze';

/** Generates rack drawings in a Web Worker; only the newest request resolves (stale replies are dropped). */
export function useRackDrawing() {
  const worker = useRef<Worker | null>(null);
  const gate = useRef(createLatestGate());
  const pending = useRef(new Map<number, { resolve: (t: string) => void; reject: (e: Error) => void }>());

  useEffect(() => {
    const w = new Worker(new URL('../workers/rack.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    w.onmessage = (ev: MessageEvent<{ id: number; ok: boolean; text?: string; error?: string }>) => {
      const p = pending.current.get(ev.data.id);
      pending.current.delete(ev.data.id);
      if (!p || !gate.current.accept(ev.data.id)) return p?.reject(new Error('superseded'));
      if (ev.data.ok) p.resolve(ev.data.text!);
      else p.reject(new Error(ev.data.error ?? 'Drawing failed'));
    };
    const map = pending.current;
    return () => {
      w.terminate();
      worker.current = null;
      map.clear();
    };
  }, []);

  return useCallback((format: 'svg' | 'dxf', rack: Rack, analysis: RackAnalysis) => {
    return new Promise<string>((resolve, reject) => {
      const w = worker.current;
      if (!w) return reject(new Error('Drawing worker not ready'));
      const id = gate.current.next();
      pending.current.set(id, { resolve, reject });
      w.postMessage({ id, rack, analysis, format });
    });
  }, []);
}
