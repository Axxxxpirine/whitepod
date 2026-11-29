import { TILE_SIZE } from '../../constants';
import { getBuildingType } from '../../data/buildingCatalog';
import type { Building } from '../../types';

/**
 * Where energy cables lie on the ground: from the edge of one building's
 * footprint to the edge of the other's, along the line between their centres,
 * with the plugs on those edges. Worked out when links or buildings change,
 * never per frame.
 */

export interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

/** One energy link, as a straight run between two points of the world (px). */
export interface EnergyLinkSegment {
  readonly fromId: number;
  readonly toId: number;
  readonly fromPoint: WorldPoint;
  readonly toPoint: WorldPoint;
}

/** Width of a cable's sheath, in world px. */
export const CABLE_SHEATH_WIDTH = 6;
/** Distance between the axes of cables laid side by side: one sheath, so they touch. */
export const CABLE_PARALLEL_SPACING = 6;
/** Cables whose lines come this close (world px) and whose spans overlap share a run. */
export const CABLE_OVERLAP_TOLERANCE = 2;
/** Shortest shared span (world px) that counts as an overlap, not two runs meeting end to end. */
const MIN_OVERLAP = 0.5;
/** Side of the cells used to find cables that may share a run (world px). */
const BUCKET_SIZE = 4 * TILE_SIZE;

interface FootprintBox {
  readonly cx: number;
  readonly cy: number;
  readonly halfW: number;
  readonly halfH: number;
}

function footprintBox(building: Building): FootprintBox {
  // An unknown type still gets a one-tile footprint, so a cable never starts in the void.
  const footprint = getBuildingType(building.typeId)?.footprint ?? { w: 1, h: 1 };
  return {
    cx: (building.origin.x + footprint.w / 2) * TILE_SIZE,
    cy: (building.origin.y + footprint.h / 2) * TILE_SIZE,
    halfW: (footprint.w / 2) * TILE_SIZE,
    halfH: (footprint.h / 2) * TILE_SIZE,
  };
}

/** Share of the vector (dx, dy) that stays inside a box centred on its start. */
function exitFraction(box: FootprintBox, dx: number, dy: number): number {
  const tx = dx === 0 ? Infinity : box.halfW / Math.abs(dx);
  const ty = dy === 0 ? Infinity : box.halfH / Math.abs(dy);
  return Math.min(tx, ty);
}

/** The centre of a building's footprint, in world px. */
export function footprintCenter(building: Building): WorldPoint {
  const box = footprintBox(building);
  return { x: box.cx, y: box.cy };
}

/**
 * Where a straight line from the centre of `building` towards `target` leaves
 * its footprint (the centre itself when `target` lies inside it).
 */
export function footprintEdgeToward(building: Building, target: WorldPoint): WorldPoint {
  const box = footprintBox(building);
  const dx = target.x - box.cx;
  const dy = target.y - box.cy;
  const t = Math.min(1, exitFraction(box, dx, dy));
  if (!Number.isFinite(t)) return { x: box.cx, y: box.cy };
  return { x: box.cx + dx * t, y: box.cy + dy * t };
}

/**
 * The two ends of the cable between `from` and `to`: the line between the
 * centres of their footprints, clipped to each footprint's edge. Touching
 * footprints give a cable of no length, both ends on the shared edge.
 */
export function cableEndpoints(from: Building, to: Building): { a: WorldPoint; b: WorldPoint } {
  const boxA = footprintBox(from);
  const boxB = footprintBox(to);
  const dx = boxB.cx - boxA.cx;
  const dy = boxB.cy - boxA.cy;
  if (dx === 0 && dy === 0) {
    const centre = { x: boxA.cx, y: boxA.cy };
    return { a: centre, b: centre };
  }

  const tA = exitFraction(boxA, dx, dy);
  const tB = exitFraction(boxB, dx, dy);
  if (tA + tB >= 1) {
    // Footprints touch (or overlap): the plugs meet where the boxes do.
    const t = Math.min(tA, 1);
    const meet = { x: boxA.cx + dx * t, y: boxA.cy + dy * t };
    return { a: meet, b: meet };
  }
  return {
    a: { x: boxA.cx + dx * tA, y: boxA.cy + dy * tA },
    b: { x: boxB.cx - dx * tB, y: boxB.cy - dy * tB },
  };
}

/**
 * Where the plugs of a cable sit: `inset` px inside each end along the cable,
 * so a plug `2 * inset` long rests just outside its footprint. On a cable
 * shorter than two plugs, both meet in its middle.
 */
export function plugCentres(segment: EnergyLinkSegment, inset: number): { a: WorldPoint; b: WorldPoint } {
  const { fromPoint: a, toPoint: b } = segment;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length <= 1e-6) return { a, b };
  const shift = Math.min(inset, length / 2) / length;
  const dx = (b.x - a.x) * shift;
  const dy = (b.y - a.y) * shift;
  return { a: { x: a.x + dx, y: a.y + dy }, b: { x: b.x - dx, y: b.y - dy } };
}

/** Unit direction of a segment, turned to point right (or down when vertical); null when it has no length. */
function canonicalDirection(segment: EnergyLinkSegment): { ux: number; uy: number; length: number } | null {
  let dx = segment.toPoint.x - segment.fromPoint.x;
  let dy = segment.toPoint.y - segment.fromPoint.y;
  const length = Math.hypot(dx, dy);
  if (length <= 1e-6) return null;
  if (dx < 0 || (dx === 0 && dy < 0)) {
    dx = -dx;
    dy = -dy;
  }
  return { ux: dx / length, uy: dy / length, length };
}

function samePair(p: EnergyLinkSegment, q: EnergyLinkSegment): boolean {
  return (p.fromId === q.fromId && p.toId === q.toId) || (p.fromId === q.toId && p.toId === q.fromId);
}

/** True when `q` runs along `p`: both its ends within the tolerance of `p`'s line, and a shared span. */
function runsAlong(p: EnergyLinkSegment, q: EnergyLinkSegment): boolean {
  const dir = canonicalDirection(p);
  if (!dir || !canonicalDirection(q)) return false;
  const { ux, uy, length } = dir;
  const origin = segmentStart(p, ux, uy);
  const across = (point: WorldPoint) => ux * (point.y - origin.y) - uy * (point.x - origin.x);
  if (Math.abs(across(q.fromPoint)) > CABLE_OVERLAP_TOLERANCE) return false;
  if (Math.abs(across(q.toPoint)) > CABLE_OVERLAP_TOLERANCE) return false;
  const along = (point: WorldPoint) => ux * (point.x - origin.x) + uy * (point.y - origin.y);
  const t0 = along(q.fromPoint);
  const t1 = along(q.toPoint);
  const shared = Math.min(length, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1));
  return shared > MIN_OVERLAP;
}

/** The end of `segment` the canonical direction starts from. */
function segmentStart(segment: EnergyLinkSegment, ux: number, uy: number): WorldPoint {
  const dx = segment.toPoint.x - segment.fromPoint.x;
  const dy = segment.toPoint.y - segment.fromPoint.y;
  return dx * ux + dy * uy >= 0 ? segment.fromPoint : segment.toPoint;
}

function overlaps(p: EnergyLinkSegment, q: EnergyLinkSegment): boolean {
  return samePair(p, q) || runsAlong(p, q) || runsAlong(q, p);
}

function compareByBuildingIds(p: EnergyLinkSegment, q: EnergyLinkSegment): number {
  return (
    Math.min(p.fromId, p.toId) - Math.min(q.fromId, q.toId) ||
    Math.max(p.fromId, p.toId) - Math.max(q.fromId, q.toId) ||
    p.fromId - q.fromId ||
    p.toId - q.toId
  );
}

/** Pairs of segments whose boxes (grown by the tolerance) share a bucket: the only ones that may overlap. */
function forEachCandidatePair(segments: readonly EnergyLinkSegment[], visit: (i: number, j: number) => void): void {
  const buckets = new Map<string, number[]>();
  const cellsOf: string[][] = [];
  segments.forEach((segment, index) => {
    const pad = CABLE_OVERLAP_TOLERANCE;
    const x0 = Math.floor((Math.min(segment.fromPoint.x, segment.toPoint.x) - pad) / BUCKET_SIZE);
    const x1 = Math.floor((Math.max(segment.fromPoint.x, segment.toPoint.x) + pad) / BUCKET_SIZE);
    const y0 = Math.floor((Math.min(segment.fromPoint.y, segment.toPoint.y) - pad) / BUCKET_SIZE);
    const y1 = Math.floor((Math.max(segment.fromPoint.y, segment.toPoint.y) + pad) / BUCKET_SIZE);
    const cells: string[] = [];
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const key = `${cx}:${cy}`;
        cells.push(key);
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = [];
          buckets.set(key, bucket);
        }
        bucket.push(index);
      }
    }
    cellsOf.push(cells);
  });

  // Each pair is visited once, from its lower index, however many buckets it shares.
  const lastVisitedFrom = new Int32Array(segments.length).fill(-1);
  for (let i = 0; i < segments.length; i++) {
    for (const key of cellsOf[i]!) {
      for (const j of buckets.get(key)!) {
        if (j <= i || lastVisitedFrom[j] === i) continue;
        lastVisitedFrom[j] = i;
        visit(i, j);
      }
    }
  }
}

/**
 * Lays cables that would lie on top of each other side by side: links
 * between the same pair of footprints, or whose runs overlap within
 * CABLE_OVERLAP_TOLERANCE px, are spread across their shared line,
 * CABLE_PARALLEL_SPACING px apart, ordered by building ids (so the same
 * links always land on the same side). Others come back unchanged; the
 * result keeps the order of `segments`.
 */
export function offsetParallelCables(segments: readonly EnergyLinkSegment[]): EnergyLinkSegment[] {
  const parent = segments.map((_, index) => index);
  const root = (index: number): number => {
    let current = index;
    while (parent[current] !== current) {
      parent[current] = parent[parent[current]!]!;
      current = parent[current]!;
    }
    return current;
  };

  forEachCandidatePair(segments, (i, j) => {
    if (!overlaps(segments[i]!, segments[j]!)) return;
    const ri = root(i);
    const rj = root(j);
    if (ri !== rj) parent[Math.max(ri, rj)] = Math.min(ri, rj);
  });

  const groups = new Map<number, number[]>();
  segments.forEach((_, index) => {
    const r = root(index);
    const group = groups.get(r);
    if (group) group.push(index);
    else groups.set(r, [index]);
  });

  const result = segments.slice();
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    members.sort((a, b) => compareByBuildingIds(segments[a]!, segments[b]!));
    const reference = members.map((index) => segments[index]!).find((segment) => canonicalDirection(segment));
    const dir = reference && canonicalDirection(reference);
    if (!reference || !dir) continue;
    // One normal for the whole group, from its first link with a length.
    const nx = -dir.uy;
    const ny = dir.ux;
    const origin = segmentStart(reference, dir.ux, dir.uy);
    members.forEach((index, slot) => {
      const segment = segments[index]!;
      const midX = (segment.fromPoint.x + segment.toPoint.x) / 2;
      const midY = (segment.fromPoint.y + segment.toPoint.y) / 2;
      const current = nx * (midX - origin.x) + ny * (midY - origin.y);
      const target = (slot - (members.length - 1) / 2) * CABLE_PARALLEL_SPACING;
      const shift = target - current;
      result[index] = {
        fromId: segment.fromId,
        toId: segment.toId,
        fromPoint: { x: segment.fromPoint.x + nx * shift, y: segment.fromPoint.y + ny * shift },
        toPoint: { x: segment.toPoint.x + nx * shift, y: segment.toPoint.y + ny * shift },
      };
    });
  }
  return result;
}
