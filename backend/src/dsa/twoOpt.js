// 2-opt improvement: reverse a section of the route when that shortens it.
// A reversal that would deliver a tiffin before picking it up is rejected.
// O(k^3) per pass with the straightforward cost check; k is one collector's stops.
import { respectsPrecedence, routeCost } from './routeMetrics.js';

export function twoOpt(start, tasks, matrix, maxPasses = 20) {
  let best = tasks.slice();
  let bestCost = routeCost(start, best, matrix);

  for (let pass = 0; pass < maxPasses; pass += 1) {
    let improved = false;
    for (let i = 0; i < best.length - 1; i += 1) {
      for (let j = i + 1; j < best.length; j += 1) {
        const candidate = best.slice();
        for (let a = i, b = j; a < b; a += 1, b -= 1) {
          const held = candidate[a];
          candidate[a] = candidate[b];
          candidate[b] = held;
        }
        if (!respectsPrecedence(candidate)) continue;
        const cost = routeCost(start, candidate, matrix);
        if (cost < bestCost) {
          best = candidate;
          bestCost = cost;
          improved = true;
        }
      }
    }
    if (!improved) break;
  }
  return best;
}
