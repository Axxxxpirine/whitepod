import type { Application } from 'pixi.js';
import type { GameEngine } from '../../engine/GameEngine';
import { BeltFlowAnimator } from '../BeltFlowAnimator';
import { BeltRenderer } from '../BeltRenderer';
import { BuildingRenderer } from '../BuildingRenderer';
import { EnergyLinkRenderer, type LinkPreviewState } from '../EnergyLinkRenderer';
import type { WorldTextures } from './worldTextures';

export interface GroundRenderers {
  readonly energyLinks: EnergyLinkRenderer;
  readonly belts: BeltRenderer;
  readonly beltFlow: BeltFlowAnimator;
  readonly buildings: BuildingRenderer;
}

/**
 * The renderers of what stands on the ground, in their stacking order (each
 * adds its layers to the stage when built), bottom to top:
 * - cables, lying on the ground;
 * - belts and the items they carry, with their shadows;
 * - buildings with their shadows: set over the belt ends (a belt's cap goes
 *   under the machine it feeds), their shadows falling on the belts;
 * - the buildings' port lights and status lights, above the machines.
 */
export function createGroundRenderers(
  app: Application,
  engine: GameEngine,
  options: { textures: WorldTextures; linkPreview: () => LinkPreviewState },
): GroundRenderers {
  const { textures } = options;
  const energyLinks = new EnergyLinkRenderer(app, engine, options.linkPreview, { textures });
  const belts = new BeltRenderer(app, engine, {
    textures,
    movingBeltIds: () => beltFlow.getMovingBeltIds(),
  });
  const beltFlow = new BeltFlowAnimator(app, engine, { textures });
  const buildings = new BuildingRenderer(app, engine, { textures });
  return { energyLinks, belts, beltFlow, buildings };
}
