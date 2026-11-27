'use client';
import { useEffect, useRef, useState } from 'react';
import { createLatestGate, type EnclosureGeometry, type EnclosureInput, type EnclosureResult } from '@/engine';

export interface EnclosureState {
  result: EnclosureResult | null;
  geometry: EnclosureGeometry | null;
  error: string | null;
  busy: boolean;
}

/**
 * Runs the enclosure solver in a Web Worker. Rapid input changes post
 * new requests; only the newest reply is applied (stale-result rejection).
 */
export function useEnclosure(input: EnclosureInput): EnclosureState {
  const workerRef = useRef<Worker | null>(null);
  const gateRef = useRef(createLatestGate());
  const [state, setState] = useState<EnclosureState>({ result: null, geometry: null, error: null, busy: true });

  useEffect(() => {
    const worker = new Worker(new URL('../workers/geometry.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = (ev: MessageEvent) => {
      const data = ev.data as
        | { id: number; ok: true; result: EnclosureResult; geometry: EnclosureGeometry }
        | { id: number; ok: false; error: string };
      if (!gateRef.current.accept(data.id)) return; // stale
      setState(
        data.ok
          ? { result: data.result, geometry: data.geometry, error: null, busy: false }
          : (s) => ({ ...s, error: data.error, busy: false }),
      );
    };
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  const key = JSON.stringify(input);
  useEffect(() => {
    const w = workerRef.current;
    if (!w) return;
    const id = gateRef.current.next();
    setState((s) => ({ ...s, busy: true }));
    w.postMessage({ id, input: JSON.parse(key) as EnclosureInput });
    // (stale replies are dropped by the gate in onmessage)
  }, [key]);

  return state;
}
