import { PIXI } from '@/design/tokens';
import { isExtractorTypeId, isProcessorTypeId } from '../data/buildingCatalog';
import type { GameEngine } from '../engine/GameEngine';
import type { PowerState } from '../types';

export type MachineLight = 'ok' | 'waiting' | 'warn' | 'error' | 'off';

export interface MachineStatus {
  light: MachineLight;
  /** What to say about it: only warnings and errors have words. */
  tag: string | null;
}

export interface MachineStatusInput {
  powerState: PowerState;
  logistics: { badInput: boolean; missingInput: boolean; blockedOutput: boolean } | null;
  /** Units left under an extractor, null for any other machine. */
  depositRemaining: number | null;
  /** Makes something (extractor, or a machine with a recipe). */
  isProducer: boolean;
}

/**
 * The one reading of a machine's condition, worst problem first. The map
 * lights, their labels and the inspector chip all come from here.
 */
export function getMachineStatus({ powerState, logistics, depositRemaining, isProducer }: MachineStatusInput): MachineStatus {
  if (logistics?.badInput) return { light: 'error', tag: 'Mauvaise entrée' };
  if (logistics?.blockedOutput) return { light: 'error', tag: 'Sortie bloquée' };
  if (powerState === 'unpowered') return { light: 'warn', tag: 'Sans énergie' };
  if (depositRemaining === 0) return { light: 'warn', tag: 'Gisement épuisé' };
  if (logistics?.missingInput) return { light: 'waiting', tag: null };
  if (powerState === 'powered' && isProducer) return { light: 'ok', tag: null };
  return { light: 'off', tag: null };
}

export const MACHINE_LIGHT_COLOR: Record<Exclude<MachineLight, 'off'>, number> = {
  ok: PIXI.phosphor,
  waiting: PIXI.amber,
  warn: PIXI.amber,
  error: PIXI.red,
};

const BREATH_PERIOD_MS = 2400;
const BLINK_PERIOD_MS = 900;
const BREATH_MIN = 0.45;

/**
 * Alpha of a light at a given moment. Pure of the light itself: every light
 * of a state shares the same value, computed once per frame.
 */
export function getMachineLightAlpha(light: MachineLight, nowMs: number): number {
  switch (light) {
    case 'ok': {
      const phase = (nowMs % BREATH_PERIOD_MS) / BREATH_PERIOD_MS;
      return BREATH_MIN + (1 - BREATH_MIN) * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
    }
    case 'warn':
      return nowMs % BLINK_PERIOD_MS < BLINK_PERIOD_MS / 2 ? 1 : 0.2;
    case 'waiting':
    case 'error':
      return 1;
    case 'off':
      return 0;
  }
}

/**
 * Status of a building read from the engine. The only place the inputs are
 * assembled, so the map and the inspector cannot disagree: a producer is an
 * extractor, or a machine with a recipe (it has something to output).
 */
export function readMachineStatus(engine: GameEngine, buildingId: number): MachineStatus {
  const building = engine.getBuildings().get(buildingId);
  const isProducer =
    !!building &&
    (isExtractorTypeId(building.typeId) || isProcessorTypeId(building.typeId)) &&
    engine.getProducerResourceType(buildingId) !== null;
  return getMachineStatus({
    powerState: engine.getBuildingPowerState(buildingId),
    logistics: engine.getProcessorLogisticsStatus(buildingId),
    depositRemaining: engine.getDepositRemaining(buildingId),
    isProducer,
  });
}
