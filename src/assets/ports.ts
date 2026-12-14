/**
 * Typed connection anchors and topology validation for the asset library.
 *
 * Scope: this module decides whether two anchors may be *joined* (type,
 * direction, polarity, connection limits) and whether a bench graph is
 * topologically coherent (every power feed passes a protection device,
 * no output→output joins, wireless links stay logical). It never decides
 * ampacity, fuse rating or wire size — that is electrical approval, which
 * needs verified manufacturer data (QA Q08) and lives in src/engine.
 */

export type PortDomain = 'power' | 'control' | 'analog_signal' | 'amplified_audio' | 'wireless' | 'digital_audio' | 'data' | 'mechanical' | 'path';
export type PortDirection = 'input' | 'output' | 'bidirectional' | 'return' | 'logical' | 'attachment' | 'endpoint';
export type Polarity = 'positive' | 'negative' | 'signal' | 'none';

/** Canonical anchor keys (Port_Schema, split into one key per role). */
export const ANCHOR_KEYS = [
  'batt_pos', 'ground', 'remote_in', 'remote_out',
  'rca_in', 'rca_out', 'speaker_pos', 'speaker_neg', 'speaker_in_pos', 'speaker_in_neg',
  'bt_rx', 'bt_tx', 'optical_in', 'optical_out', 'usb', 'mount', 'end_a', 'end_b', 'antenna', 'power_in', 'power_out', 'aux35_jack',
] as const;
export type AnchorKey = (typeof ANCHOR_KEYS)[number];

export interface PortType {
  key: AnchorKey;
  family: string; // Port_Schema family name
  domain: PortDomain;
  direction: PortDirection;
  polarity: Polarity;
}

export const PORT_TYPES: Record<AnchorKey, PortType> = {
  batt_pos: { key: 'batt_pos', family: 'DC power', domain: 'power', direction: 'bidirectional', polarity: 'positive' },
  power_in: { key: 'power_in', family: 'DC power', domain: 'power', direction: 'input', polarity: 'positive' },
  power_out: { key: 'power_out', family: 'DC power', domain: 'power', direction: 'output', polarity: 'positive' },
  ground: { key: 'ground', family: 'DC return', domain: 'power', direction: 'return', polarity: 'negative' },
  remote_in: { key: 'remote_in', family: 'Remote turn-on', domain: 'control', direction: 'input', polarity: 'positive' },
  remote_out: { key: 'remote_out', family: 'Remote turn-on', domain: 'control', direction: 'output', polarity: 'positive' },
  rca_in: { key: 'rca_in', family: 'RCA audio', domain: 'analog_signal', direction: 'input', polarity: 'signal' },
  rca_out: { key: 'rca_out', family: 'RCA audio', domain: 'analog_signal', direction: 'output', polarity: 'signal' },
  speaker_pos: { key: 'speaker_pos', family: 'Speaker output', domain: 'amplified_audio', direction: 'output', polarity: 'positive' },
  speaker_neg: { key: 'speaker_neg', family: 'Speaker output', domain: 'amplified_audio', direction: 'output', polarity: 'negative' },
  speaker_in_pos: { key: 'speaker_in_pos', family: 'Speaker output', domain: 'amplified_audio', direction: 'input', polarity: 'positive' },
  speaker_in_neg: { key: 'speaker_in_neg', family: 'Speaker output', domain: 'amplified_audio', direction: 'input', polarity: 'negative' },
  bt_rx: { key: 'bt_rx', family: 'Bluetooth', domain: 'wireless', direction: 'logical', polarity: 'none' },
  bt_tx: { key: 'bt_tx', family: 'Bluetooth', domain: 'wireless', direction: 'logical', polarity: 'none' },
  optical_in: { key: 'optical_in', family: 'Optical', domain: 'digital_audio', direction: 'input', polarity: 'none' },
  optical_out: { key: 'optical_out', family: 'Optical', domain: 'digital_audio', direction: 'output', polarity: 'none' },
  usb: { key: 'usb', family: 'USB', domain: 'data', direction: 'bidirectional', polarity: 'none' },
  antenna: { key: 'antenna', family: 'Antenna', domain: 'data', direction: 'input', polarity: 'signal' },
  aux35_jack: { key: 'aux35_jack', family: 'RCA audio', domain: 'analog_signal', direction: 'bidirectional', polarity: 'signal' },
  mount: { key: 'mount', family: 'Mount', domain: 'mechanical', direction: 'attachment', polarity: 'none' },
  end_a: { key: 'end_a', family: 'Cable endpoint', domain: 'path', direction: 'endpoint', polarity: 'none' },
  end_b: { key: 'end_b', family: 'Cable endpoint', domain: 'path', direction: 'endpoint', polarity: 'none' },
};

export type Vec3 = [number, number, number];

/** An anchor on an asset. Positions are mm in the asset frame (Y-up, front −Z). */
export interface AnchorSpec {
  name: string; // GLB node name, ANCHOR_*
  key: AnchorKey;
  positionMm: Vec3;
  /** Unit vector pointing out of the connector (the direction a mating plug arrives from). */
  normal: Vec3;
  channel?: string;
  maxConnections: number;
  /** Cable ends only: what this end carries (power+, ground, rca, speaker...). */
  carries?: CableCarry;
  /** Cable ends only: which conductor of a polarised pair this end is. */
  conductorPolarity?: 'positive' | 'negative';
}

/** What a cable conductor carries; decides which device ports an end may mate with. */
export type CableCarry = 'power' | 'ground' | 'remote' | 'rca' | 'speaker' | 'optical' | 'usb' | 'aux35';

const CARRY_MATES: Record<CableCarry, AnchorKey[]> = {
  power: ['batt_pos', 'power_in', 'power_out'],
  ground: ['ground'],
  remote: ['remote_in', 'remote_out'],
  rca: ['rca_in', 'rca_out'],
  speaker: ['speaker_pos', 'speaker_neg', 'speaker_in_pos', 'speaker_in_neg'],
  optical: ['optical_in', 'optical_out'],
  usb: ['usb'],
  aux35: ['aux35_jack'],
};

export interface Endpoint { node: string; anchor: AnchorSpec }
export type JoinResult = { ok: true; kind: 'physical' | 'logical' } | { ok: false; reason: string };

const isCableEnd = (a: AnchorSpec) => a.key === 'end_a' || a.key === 'end_b';

/** May these two anchors be joined directly? Pure type/direction/polarity check. */
export function canJoin(a: AnchorSpec, b: AnchorSpec): JoinResult {
  const ta = PORT_TYPES[a.key];
  const tb = PORT_TYPES[b.key];
  if (ta.domain === 'mechanical' || tb.domain === 'mechanical') {
    return ta.domain === tb.domain ? { ok: true, kind: 'physical' } : { ok: false, reason: 'mount points only attach to mount points' };
  }
  // Wireless is a logical link between a transmitter and a receiver, never a cable.
  if (ta.domain === 'wireless' || tb.domain === 'wireless') {
    if (isCableEnd(a) || isCableEnd(b)) return { ok: false, reason: 'Bluetooth is wireless: there is no physical Bluetooth cable' };
    const pair = new Set([a.key, b.key]);
    return pair.has('bt_tx') && pair.has('bt_rx') ? { ok: true, kind: 'logical' } : { ok: false, reason: 'a Bluetooth link needs one transmitter and one receiver' };
  }
  if (isCableEnd(a) && isCableEnd(b)) return { ok: false, reason: 'join cables through a terminal, coupler or block, not end to end' };
  if (isCableEnd(a) || isCableEnd(b)) {
    const end = isCableEnd(a) ? a : b;
    const port = isCableEnd(a) ? b : a;
    if (!end.carries) return { ok: false, reason: `cable end ${end.name} does not declare what it carries` };
    if (!CARRY_MATES[end.carries].includes(port.key)) return { ok: false, reason: `${end.carries} conductor cannot mate with ${port.key}` };
    const pp = PORT_TYPES[port.key].polarity;
    if (end.conductorPolarity && (pp === 'positive' || pp === 'negative') && end.conductorPolarity !== pp) {
      return { ok: false, reason: `${end.conductorPolarity} conductor on a ${pp} terminal (reversed polarity)` };
    }
    return { ok: true, kind: 'physical' };
  }
  // Direct device-to-device joins (e.g. fuse holder bolted onto a battery post).
  if (ta.domain !== tb.domain) return { ok: false, reason: `${ta.domain} cannot join ${tb.domain}` };
  if (ta.polarity !== tb.polarity && ta.polarity !== 'signal' && tb.polarity !== 'signal') {
    return { ok: false, reason: `polarity mismatch (${ta.polarity} to ${tb.polarity})` };
  }
  if (ta.direction === 'output' && tb.direction === 'output') return { ok: false, reason: 'output cannot drive another output' };
  if (ta.direction === 'input' && tb.direction === 'input') return { ok: false, reason: 'two inputs have no source' };
  return { ok: true, kind: 'physical' };
}

// ---------------------------------------------------------------------------
// Bench graph
// ---------------------------------------------------------------------------

export type NodeRole = 'source' | 'protection' | 'distribution' | 'load' | 'cable' | 'signal' | 'passive';

export interface BenchNode {
  id: string;
  assetId: string;
  role: NodeRole;
  anchors: AnchorSpec[];
  /** Electrical approval comes only from verified data; generic previews are always false. */
  electricallyVerified: boolean;
}

export interface BenchLink { a: { node: string; anchor: string }; b: { node: string; anchor: string } }

export type IssueSeverity = 'block' | 'warn';
export interface GraphIssue { severity: IssueSeverity; code: string; message: string; node?: string }

export interface GraphReport {
  /** Topology/visual checks only. */
  topologyOk: boolean;
  issues: GraphIssue[];
  /** Always false unless every powered node is electrically verified AND topology passes. */
  electricalApproval: false | true;
  electricalBlockers: string[];
}

function anchorOf(nodes: Map<string, BenchNode>, ref: { node: string; anchor: string }): AnchorSpec | undefined {
  return nodes.get(ref.node)?.anchors.find((x) => x.name === ref.anchor);
}

/** Validate a bench: joins, connection limits, fused power feeds, wireless links. */
export function validateBench(nodeList: BenchNode[], links: BenchLink[]): GraphReport {
  const nodes = new Map(nodeList.map((n) => [n.id, n]));
  const issues: GraphIssue[] = [];
  const use = new Map<string, number>();

  for (const l of links) {
    const a = anchorOf(nodes, l.a);
    const b = anchorOf(nodes, l.b);
    if (!a || !b) { issues.push({ severity: 'block', code: 'dangling', message: `link references a missing anchor (${l.a.node}.${l.a.anchor} ↔ ${l.b.node}.${l.b.anchor})` }); continue; }
    const r = canJoin(a, b);
    if (!r.ok) issues.push({ severity: 'block', code: 'bad_join', message: `${l.a.node}.${a.name} ↔ ${l.b.node}.${b.name}: ${r.reason}`, node: l.a.node });
    for (const [ref, an] of [[l.a, a], [l.b, b]] as const) {
      const k = `${ref.node}.${an.name}`;
      const n = (use.get(k) ?? 0) + 1;
      use.set(k, n);
      if (n === an.maxConnections + 1) issues.push({ severity: 'block', code: 'over_limit', message: `${k} allows ${an.maxConnections} connection(s)`, node: ref.node });
    }
  }

  // Each cable's two ends must carry the same thing (a power cable has power at both ends).
  for (const n of nodeList.filter((x) => x.role === 'cable')) {
    const ends = n.anchors.filter(isCableEnd);
    const carried = new Set(ends.map((e) => e.carries));
    if (ends.length >= 2 && carried.size > 1 && !(carried.has('aux35') && carried.has('rca'))) {
      issues.push({ severity: 'block', code: 'cable_mismatch', message: `${n.id} ends carry different conductors`, node: n.id });
    }
  }

  // Power path: from every source positive, walk through cables/distribution; a load
  // reached before any protection node is an unfused feed.
  const adj = new Map<string, Set<string>>();
  const touch = (x: string, y: string) => { (adj.get(x) ?? adj.set(x, new Set()).get(x)!).add(y); };
  const powerish = (an: AnchorSpec | undefined) => !!an && (PORT_TYPES[an.key].domain === 'power' && an.key !== 'ground' || an.carries === 'power');
  for (const l of links) {
    const a = anchorOf(nodes, l.a);
    const b = anchorOf(nodes, l.b);
    if (powerish(a) && powerish(b)) { touch(l.a.node, l.b.node); touch(l.b.node, l.a.node); }
  }
  for (const src of nodeList.filter((n) => n.role === 'source')) {
    const seen = new Set([src.id]);
    const stack = [...(adj.get(src.id) ?? [])];
    while (stack.length) {
      const id = stack.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      const n = nodes.get(id);
      if (!n || n.role === 'protection') continue; // protected beyond this point
      if (n.role === 'load') { issues.push({ severity: 'block', code: 'unfused_feed', message: `${n.id} is fed from ${src.id} without a fuse or breaker in the run`, node: n.id }); continue; }
      stack.push(...(adj.get(id) ?? []));
    }
  }

  for (const n of nodeList.filter((x) => x.role === 'load')) {
    const g = n.anchors.find((x) => x.key === 'ground');
    if (g && !links.some((l) => (l.a.node === n.id && l.a.anchor === g.name) || (l.b.node === n.id && l.b.anchor === g.name))) {
      issues.push({ severity: 'warn', code: 'no_ground', message: `${n.id} has no ground connection`, node: n.id });
    }
  }

  const topologyOk = !issues.some((i) => i.severity === 'block');
  const unverified = nodeList.filter((n) => n.role !== 'passive' && n.role !== 'signal' && !n.electricallyVerified).map((n) => n.id);
  const electricalBlockers = [
    ...(topologyOk ? [] : ['topology has blocking issues']),
    ...unverified.map((id) => `${id}: no verified manufacturer electrical data (QA Q08)`),
  ];
  return { topologyOk, issues, electricalApproval: electricalBlockers.length === 0, electricalBlockers };
}
