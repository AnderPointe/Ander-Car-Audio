/// <reference lib="webworker" />
/**
 * Geometry worker (AA-210). All enclosure solving and panel geometry
 * happens here, off the main thread. Replies carry the request id so the
 * main thread can drop stale results.
 */
import { designEnclosure, type EnclosureInput } from '../engine/enclosure';
import { enclosureGeometry } from '../engine/geometry';

export interface GeometryRequest {
  id: number;
  input: EnclosureInput;
}

self.onmessage = (event: MessageEvent<GeometryRequest>) => {
  const { id, input } = event.data;
  try {
    const result = designEnclosure(input);
    const geometry = enclosureGeometry(input, result);
    self.postMessage({ id, ok: true, result, geometry });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
