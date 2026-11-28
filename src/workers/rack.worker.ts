/// <reference lib="webworker" />
/**
 * Rack drawing generation off the main thread. Requests carry a monotonically
 * increasing id; the caller drops stale replies (same gate as the geometry worker).
 */
import { rackDxf, rackSvg } from '@/rack/drawing';
import type { RackAnalysis } from '@/rack/analyze';
import type { Rack } from '@/store/schema';

self.onmessage = (ev: MessageEvent<{ id: number; rack: Rack; analysis: RackAnalysis; format: 'svg' | 'dxf' }>) => {
  const { id, rack, analysis, format } = ev.data;
  try {
    const text = format === 'svg' ? rackSvg(rack, analysis) : rackDxf(rack, analysis);
    (self as unknown as Worker).postMessage({ id, ok: true, text });
  } catch (e) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: (e as Error).message });
  }
};
