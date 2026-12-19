import { simulate } from '../core/simulate';
import type { BattleSetup } from '../core/types';

self.onmessage = (e: MessageEvent<BattleSetup>) => {
  const result = simulate(e.data);
  (self as unknown as Worker).postMessage(result, [result.frames.buffer, result.events.buffer]);
};
