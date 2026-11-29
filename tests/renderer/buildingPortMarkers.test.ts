import { describe, expect, it } from 'vitest';
import { PIXI } from '@/design/tokens';
import { getBuildingType, MERGER_BASIC_BUILDING_TYPE_ID } from '@/game/data/buildingCatalog';
import { drawBuildingPortMarkers, drawPortLights, getPortLights } from '@/game/renderer/buildingPortMarkers';
import { Direction, PortKind, type Building } from '@/game/types';

const building = (typeId: string): Building => ({ id: 1, typeId, origin: { x: 4, y: 4 }, rotation: Direction.North });

function strokeColorsByKind(typeId: string): { inputs: number[]; outputs: number[] } {
  const type = getBuildingType(typeId)!;
  const colors: number[] = [];
  drawBuildingPortMarkers(
    {
      moveTo: () => {},
      lineTo: () => {},
      circle: () => {},
      fill: () => {},
      stroke: (style) => colors.push(style.color),
    },
    building(typeId),
    type,
  );
  const inputs: number[] = [];
  const outputs: number[] = [];
  type.ports.forEach((port, index) => (port.kind === PortKind.Input ? inputs : outputs).push(colors[index]!));
  return { inputs, outputs };
}

describe('building port markers (placement preview)', () => {
  it('draws inputs in phosphor and outputs in ivory, keeping amber for warnings', () => {
    const { inputs, outputs } = strokeColorsByKind(MERGER_BASIC_BUILDING_TYPE_ID);

    expect(inputs.length).toBeGreaterThan(0);
    expect(outputs.length).toBeGreaterThan(0);
    expect(new Set(inputs)).toEqual(new Set([PIXI.phosphor]));
    expect(new Set(outputs)).toEqual(new Set([PIXI.ink]));
  });
});

describe('getPortLights', () => {
  const type = getBuildingType(MERGER_BASIC_BUILDING_TYPE_ID)!;

  it('returns nothing when no port is connected', () => {
    expect(getPortLights(building(type.id), type, () => false)).toEqual([]);
  });

  it('returns only the connected ports, with the kind of each', () => {
    const input = type.ports.find((p) => p.kind === PortKind.Input)!;
    const output = type.ports.find((p) => p.kind === PortKind.Output)!;

    const lights = getPortLights(building(type.id), type, (id) => id === input.id || id === output.id);

    expect(lights.map((l) => l.kind).sort()).toEqual(['input', 'output']);
    const all = getPortLights(building(type.id), type, () => true);
    expect(all).toHaveLength(type.ports.length);
    const unconnected = type.ports.find((p) => p.id !== input.id && p.id !== output.id);
    if (unconnected) expect(lights).toHaveLength(2);
  });

  it('places a light at the same opening for the same port whatever the others do', () => {
    const input = type.ports.find((p) => p.kind === PortKind.Input)!;
    const alone = getPortLights(building(type.id), type, (id) => id === input.id);
    const among = getPortLights(building(type.id), type, () => true);
    expect(alone).toHaveLength(1);
    expect(among).toContainEqual(alone[0]);
  });

  it('draws inputs in phosphor and outputs in ivory', () => {
    const fills: number[] = [];
    drawPortLights(
      { circle: () => {}, fill: (s) => fills.push(s.color), stroke: () => {} },
      [
        { x: 0, y: 0, kind: 'input' },
        { x: 1, y: 1, kind: 'output' },
      ],
    );
    expect(fills).toEqual([PIXI.phosphor, PIXI.ink]);
  });
});
