import { describe, expect, it } from 'vitest';
import { ActionLogger } from '@/game/persistence/actionLogger';

describe('ActionLogger.getCount', () => {
  it('counts logged actions without copying the log', () => {
    const logger = new ActionLogger('count-test', () => false, null);
    expect(logger.getCount()).toBe(0);
    logger.log('ping' as never, {});
    logger.log('ping' as never, {});
    expect(logger.getCount()).toBe(2);
    expect(logger.getCount()).toBe(logger.getActions().length);
  });
});
