import { simulate } from './simulate';
import type { BattleSetup } from './types';

self.onmessage = (e: MessageEvent<BattleSetup>) => {
  const result = simulate(e.data);
  (self as unknown as Worker).postMessage(result, [result.frames.buffer, result.events.buffer]);
};
