import { describe, it, expect } from 'vitest';
import { buildGraph } from '../../src/dsa/Graph.js';
import { dijkstra } from '../../src/dsa/dijkstra.js';
import DistanceMatrix from '../../src/dsa/distanceMatrix.js';
import { nearestNeighbour } from '../../src/dsa/nearestNeighbour.js';
import { twoOpt } from '../../src/dsa/twoOpt.js';
import { naiveSequence, respectsPrecedence, routeCost } from '../../src/dsa/routeMetrics.js';
import { planRoutes, UnreachableError } from '../../src/dsa/routePlanner.js';

const edge = (from_id, to_id, time_min, blocked = false) => ({ from_id, to_id, time_min, mode: 'WALK', blocked });
const graphOf = (count, edges) => buildGraph(Array.from({ length: count }, (_, i) => ({ id: i + 1 })), edges);
const order = (id, pickup, destination, deadline = 1000, quantity = 1) => ({ id, pickup, destination, deadline, quantity });

// 1 - 2 - 3 - 4 - 5 in a line, ten minutes apart, plus a slow direct road 1 - 5
const line = () => graphOf(5, [edge(1, 2, 10), edge(2, 3, 10), edge(3, 4, 10), edge(4, 5, 10), edge(1, 5, 100)]);

describe('Dijkstra', () => {
  it('finds the shortest time and rebuilds the path', () => {
    const result = dijkstra(line(), 1);
    expect(result.distanceTo(5)).toBe(40);
    expect(result.pathTo(5)).toEqual([1, 2, 3, 4, 5]);
    expect(result.previousOf(3)).toBe(2);
  });

  it('handles start equal to destination', () => {
    const result = dijkstra(line(), 3);
    expect(result.distanceTo(3)).toBe(0);
    expect(result.pathTo(3)).toEqual([3]);
  });

  it('avoids blocked connections', () => {
    const graph = line();
    graph.setBlocked(2, 3, true);
    const result = dijkstra(graph, 1);
    expect(result.pathTo(3)).toEqual([1, 5, 4, 3]);
    expect(result.distanceTo(3)).toBe(120);
  });

  it('reports unreachable places', () => {
    const result = dijkstra(graphOf(3, [edge(1, 2, 5)]), 1);
    expect(result.isReachable(3)).toBe(false);
    expect(result.distanceTo(3)).toBe(Infinity);
    expect(result.pathTo(3)).toBeNull();
  });

  it('matches a brute-force answer on a denser network', () => {
    const edges = [];
    for (let a = 1; a <= 8; a += 1) for (let b = a + 1; b <= 8; b += 1) if ((a * b) % 3 !== 0) edges.push(edge(a, b, ((a * 13 + b * 7) % 29) + 1));
    // Floyd-Warshall as an independent check
    const d = Array.from({ length: 9 }, (_, i) => Array.from({ length: 9 }, (_, j) => (i === j ? 0 : Infinity)));
    for (const e of edges) d[e.from_id][e.to_id] = d[e.to_id][e.from_id] = e.time_min;
    for (let k = 1; k <= 8; k += 1) for (let i = 1; i <= 8; i += 1) for (let j = 1; j <= 8; j += 1) d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j]);
    const graph = graphOf(8, edges);
    for (let i = 1; i <= 8; i += 1) for (let j = 1; j <= 8; j += 1) expect(dijkstra(graph, i).distanceTo(j)).toBe(d[i][j]);
  });
});

describe('distance matrix', () => {
  it('gives symmetric distances and paths', () => {
    const matrix = new DistanceMatrix(line());
    expect(matrix.distance(1, 4)).toBe(30);
    expect(matrix.distance(4, 1)).toBe(30);
    expect(matrix.path(4, 2)).toEqual([4, 3, 2]);
    expect(matrix.isReachable(1, 5)).toBe(true);
  });
});

describe('nearest feasible neighbour, naive baseline and 2-opt', () => {
  const matrix = new DistanceMatrix(line());
  const orders = [order(1, 5, 4), order(2, 2, 3)];

  it('never delivers before picking up', () => {
    const route = nearestNeighbour(1, orders, matrix);
    expect(route).toHaveLength(4);
    expect(respectsPrecedence(route)).toBe(true);
    // the drop at 3 is closer to the start than the pickup at 5, but order 2 is collected first
    expect(route.map((t) => `${t.type}${t.orderId}`)).toEqual(['PICKUP2', 'DROP2', 'PICKUP1', 'DROP1']);
  });

  it('builds the naive baseline in creation order, pickup then drop', () => {
    const baseline = naiveSequence(orders);
    expect(baseline.map((t) => t.location)).toEqual([5, 4, 2, 3]);
    expect(routeCost(1, baseline, matrix)).toBe(40 + 10 + 20 + 10);
  });

  it('2-opt shortens a poor route and keeps precedence', () => {
    const task = (type, orderId, location) => ({ type, orderId, location });
    // going to 5 before delivering order 1 at 3 means doubling back
    const poor = [task('PICKUP', 1, 2), task('PICKUP', 2, 5), task('DROP', 1, 3), task('DROP', 2, 4)];
    const better = twoOpt(1, poor, matrix);
    expect(routeCost(1, poor, matrix)).toBe(70);
    expect(routeCost(1, better, matrix)).toBe(50);
    expect(respectsPrecedence(better)).toBe(true);
  });

  it('2-opt keeps the original when nothing improves', () => {
    const good = nearestNeighbour(1, orders, matrix);
    expect(twoOpt(1, good, matrix)).toEqual(good);
  });

  it('detects a precedence violation', () => {
    expect(respectsPrecedence([{ type: 'DROP', orderId: 1 }, { type: 'PICKUP', orderId: 1 }])).toBe(false);
  });
});

describe('route planner', () => {
  const collector = (id, startLocationId, orders) => ({ id, name: `C${id}`, startLocationId, orders });

  it('returns stops with START, VIA, PICKUP, DROP and arrival times', () => {
    const { routes, summary, perOrder } = planRoutes(line(), [collector(7, 1, [order(1, 3, 5, 1000, 2)])]);
    expect(routes[0].stops.map((s) => [s.location_id, s.action, s.arrival_min])).toEqual([
      [1, 'START', 0], [2, 'VIA', 10], [3, 'PICKUP', 20], [4, 'VIA', 30], [5, 'DROP', 40],
    ]);
    expect(routes[0].tiffin_count).toBe(2);
    expect(summary).toMatchObject({ optimized_time: 40, naive_time: 40, saved_min: 0, collectors_used: 1, orders_assigned: 1 });
    expect(perOrder).toEqual([{ orderId: 1, arrival: 40, stopSequence: 2 }]);
  });

  it('merges shared pickups and shared destinations into one stop', () => {
    const { routes } = planRoutes(line(), [collector(1, 1, [order(1, 2, 4), order(2, 2, 4)])]);
    const keys = routes[0].stops.filter((s) => s.action !== 'VIA' && s.action !== 'START');
    expect(keys.map((s) => [s.action, s.location_id, s.order_ids])).toEqual([['PICKUP', 2, [1, 2]], ['DROP', 4, [1, 2]]]);
    expect(routes[0].total_time).toBe(30);
    expect(routes[0].naive_time).toBeGreaterThan(routes[0].total_time);
  });

  it('keeps every order with its own collector', () => {
    const { routes } = planRoutes(line(), [collector(1, 1, [order(1, 5, 4)]), collector(2, 5, [order(2, 1, 2)])]);
    expect(routes.map((r) => [r.collector_id, r.order_ids])).toEqual([[1, [1]], [2, [2]]]);
  });

  it('warns about late deliveries for different deadlines', () => {
    const { warnings } = planRoutes(line(), [collector(3, 1, [order(1, 2, 5, 25), order(2, 2, 3, 500)])]);
    expect(warnings).toEqual([{ order_id: 1, collector_id: 3, dest_id: 5, arrival_min: 40, deadline_min: 25, delay_min: 15 }]);
  });

  it('is never longer than the naive baseline', () => {
    for (let seed = 1; seed <= 150; seed += 1) {
      let n = seed;
      const random = (max) => {
        n = (n * 48271) % 2147483647;
        return n % max;
      };
      const edges = [];
      for (let v = 2; v <= 9; v += 1) edges.push(edge(1 + random(v - 1), v, 1 + random(30)));
      const orders = Array.from({ length: 1 + random(5) }, (_, i) => order(i + 1, 1 + random(9), 1 + random(9), random(120)));
      const { routes } = planRoutes(graphOf(9, edges), [collector(1, 1, orders)], { useTwoOpt: seed % 2 === 0 });
      expect(routes[0].total_time).toBeLessThanOrEqual(routes[0].naive_time);
      // each order is collected before it is delivered in the final stop list
      for (const o of orders) {
        const picked = routes[0].stops.findIndex((s) => s.action === 'PICKUP' && s.order_ids.includes(o.id));
        const dropped = routes[0].stops.findIndex((s) => s.action === 'DROP' && s.order_ids.includes(o.id));
        expect(picked).toBeGreaterThanOrEqual(0);
        expect(dropped).toBeGreaterThan(picked);
      }
    }
  });

  it('fails clearly when a place cannot be reached', () => {
    const graph = graphOf(3, [edge(1, 2, 5), edge(2, 3, 5, true)]);
    expect(() => planRoutes(graph, [collector(1, 1, [order(1, 2, 3)])])).toThrow(UnreachableError);
  });

  it('handles no work at all', () => {
    expect(planRoutes(line(), []).summary).toMatchObject({ naive_time: 0, optimized_time: 0, saved_percent: 0, collectors_used: 0 });
    expect(planRoutes(line(), [collector(1, 1, [])]).routes).toEqual([]);
  });
});
