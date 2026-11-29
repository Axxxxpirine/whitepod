import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/game/engine/GameEngine';
import { ResourceType, TileType } from '@/game/types';
import { getMachineLightAlpha, getMachineStatus, readMachineStatus, type MachineStatusInput } from '@/game/ui/machineStatus';

const calm: MachineStatusInput = {
  powerState: 'powered',
  logistics: { badInput: false, missingInput: false, blockedOutput: false },
  depositRemaining: null,
  isProducer: true,
};
const status = (over: Partial<MachineStatusInput>, flags: Partial<NonNullable<MachineStatusInput['logistics']>> = {}) =>
  getMachineStatus({ ...calm, ...over, logistics: { ...calm.logistics!, ...flags } });

describe('getMachineStatus', () => {
  it('reports a bad input as an error, before anything else', () => {
    expect(status({ powerState: 'unpowered', depositRemaining: 0 }, { badInput: true, blockedOutput: true, missingInput: true }))
      .toEqual({ light: 'error', tag: 'Mauvaise entrée' });
  });

  it('reports a bad input even on an unpowered machine', () => {
    expect(status({ powerState: 'unpowered' }, { badInput: true })).toEqual({ light: 'error', tag: 'Mauvaise entrée' });
  });

  it('reports a blocked output as an error, before power', () => {
    expect(status({ powerState: 'unpowered' }, { blockedOutput: true, missingInput: true }))
      .toEqual({ light: 'error', tag: 'Sortie bloquée' });
  });

  it('reports an unpowered machine as a warning, before an empty deposit', () => {
    expect(status({ powerState: 'unpowered', depositRemaining: 0 }, { missingInput: true }))
      .toEqual({ light: 'warn', tag: 'Sans énergie' });
  });

  it('reports an exhausted deposit as a warning', () => {
    expect(status({ depositRemaining: 0 }, { missingInput: true })).toEqual({ light: 'warn', tag: 'Gisement épuisé' });
  });

  it('waits on a missing input without saying anything', () => {
    expect(status({}, { missingInput: true })).toEqual({ light: 'waiting', tag: null });
  });

  it('runs a powered producer', () => {
    expect(status({})).toEqual({ light: 'ok', tag: null });
    expect(getMachineStatus({ ...calm, logistics: null, depositRemaining: 12 })).toEqual({ light: 'ok', tag: null });
  });

  it('draws nothing for the rest', () => {
    expect(status({ isProducer: false })).toEqual({ light: 'off', tag: null });
    expect(status({ powerState: 'neutral' })).toEqual({ light: 'off', tag: null });
  });
});

describe('getMachineLightAlpha', () => {
  it('breathes over 2.4 s between a floor and full', () => {
    expect(getMachineLightAlpha('ok', 0)).toBeCloseTo(0.45);
    expect(getMachineLightAlpha('ok', 1200)).toBeCloseTo(1);
    expect(getMachineLightAlpha('ok', 2400)).toBeCloseTo(0.45);
  });

  it('blinks in steps every 0.9 s', () => {
    expect(getMachineLightAlpha('warn', 100)).toBe(1);
    expect(getMachineLightAlpha('warn', 600)).toBe(0.2);
    expect(getMachineLightAlpha('warn', 950)).toBe(1);
  });

  it('holds waiting and error steady, and off invisible', () => {
    expect(getMachineLightAlpha('waiting', 777)).toBe(1);
    expect(getMachineLightAlpha('error', 777)).toBe(1);
    expect(getMachineLightAlpha('off', 777)).toBe(0);
  });
});

describe('readMachineStatus', () => {
  function makeEngine() {
    const engine = new GameEngine(640, 480);
    engine.grid.fill(TileType.Ground);
    engine.grid.revealAll();
    return engine;
  }

  it('calls an unlinked processor without a recipe unpowered, like the map does', () => {
    const engine = makeEngine();
    const id = engine.placeBuilding('converter_basic', { x: 6, y: 6 })!;
    expect(readMachineStatus(engine, id)).toEqual({ light: 'warn', tag: 'Sans énergie' });
  });

  it('runs a powered extractor on a deposit', () => {
    const engine = makeEngine();
    engine.grid.setResource(6, 6, ResourceType.Regolith);
    const id = engine.placeBuilding('extractor_basic', { x: 6, y: 6 })!;
    engine.getBuildingPowerState = () => 'powered';
    engine.getDepositRemaining = () => 50;
    expect(readMachineStatus(engine, id)).toEqual({ light: 'ok', tag: null });
  });

  it('waits when a powered processor misses its input', () => {
    const engine = makeEngine();
    const id = engine.placeBuilding('converter_basic', { x: 6, y: 6 })!;
    engine.setProcessorRecipe(id, 'iron_oxide');
    engine.getBuildingPowerState = () => 'powered';
    engine.getProcessorLogisticsStatus = () => ({ badInput: false, missingInput: true, blockedOutput: false, assignments: [] });
    expect(readMachineStatus(engine, id)).toEqual({ light: 'waiting', tag: null });
  });

  it('leaves a powered processor without a recipe off', () => {
    const engine = makeEngine();
    const id = engine.placeBuilding('converter_basic', { x: 6, y: 6 })!;
    engine.getBuildingPowerState = () => 'powered';
    expect(readMachineStatus(engine, id)).toEqual({ light: 'off', tag: null });
  });
});
