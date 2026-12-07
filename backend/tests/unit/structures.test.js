import { describe, it, expect } from 'vitest';
import MinHeap from '../../src/dsa/MinHeap.js';
import HashMap from '../../src/dsa/HashMap.js';
import Queue from '../../src/dsa/Queue.js';
import Stack from '../../src/dsa/Stack.js';
import Graph, { buildGraph } from '../../src/dsa/Graph.js';

describe('MinHeap', () => {
  it('returns values smallest first, including duplicates', () => {
    const heap = new MinHeap();
    const values = [7, 3, 9, 1, 3, 12, 0, 5];
    values.forEach((v) => heap.insert(v));
    expect(heap.size()).toBe(values.length);
    expect(heap.peek()).toBe(0);
    const out = [];
    while (!heap.isEmpty()) out.push(heap.extractMin());
    expect(out).toEqual([...values].sort((a, b) => a - b));
  });

  it('stays ordered for many random values and handles being empty', () => {
    const heap = new MinHeap();
    expect(heap.extractMin()).toBeUndefined();
    expect(heap.peek()).toBeUndefined();
    const values = Array.from({ length: 500 }, (_, i) => (i * 7919) % 503);
    values.forEach((v) => heap.insert(v));
    const out = values.map(() => heap.extractMin());
    expect(out).toEqual([...values].sort((a, b) => a - b));
  });

  it('accepts a custom comparison', () => {
    const heap = new MinHeap((a, b) => b.priority - a.priority);
    [{ priority: 1 }, { priority: 5 }, { priority: 3 }].forEach((v) => heap.insert(v));
    expect(heap.extractMin().priority).toBe(5);
  });
});

describe('HashMap', () => {
  it('handles collisions in a single bucket', () => {
    const map = new HashMap(1);
    map.set('a', 1).set('b', 2).set('c', 3);
    expect([map.get('a'), map.get('b'), map.get('c')]).toEqual([1, 2, 3]);
  });

  it('updates, deletes and keeps entries through resizing', () => {
    const map = new HashMap(2);
    for (let i = 0; i < 200; i += 1) map.set(i, i * 2);
    map.set(5, 'changed');
    expect(map.size).toBe(200);
    expect(map.get(5)).toBe('changed');
    expect(map.delete(6)).toBe(true);
    expect(map.delete(6)).toBe(false);
    expect(map.has(6)).toBe(false);
    expect(map.size).toBe(199);
    expect(map.keys()).toHaveLength(199);
  });

  it('treats the number 1 and the text "1" as different keys', () => {
    const map = new HashMap();
    map.set(1, 'number').set('1', 'text');
    expect(map.get(1)).toBe('number');
    expect(map.get('1')).toBe('text');
  });
});

describe('Queue and Stack', () => {
  it('Queue is first in, first out', () => {
    const queue = new Queue([1, 2]);
    queue.enqueue(3);
    expect(queue.peek()).toBe(1);
    expect([queue.dequeue(), queue.dequeue(), queue.dequeue()]).toEqual([1, 2, 3]);
    expect(queue.isEmpty()).toBe(true);
    expect(queue.dequeue()).toBeUndefined();
    queue.enqueue(4); // usable again after emptying
    expect(queue.size()).toBe(1);
    expect(queue.peek()).toBe(4);
  });

  it('Stack is last in, first out', () => {
    const stack = new Stack();
    [1, 2, 3].forEach((v) => stack.push(v));
    expect(stack.peek()).toBe(3);
    expect([stack.pop(), stack.pop(), stack.pop()]).toEqual([3, 2, 1]);
    expect(stack.isEmpty()).toBe(true);
    expect(stack.pop()).toBeUndefined();
  });
});

describe('Graph', () => {
  const small = () => {
    const graph = new Graph();
    [1, 2, 3].forEach((v) => graph.addVertex(v));
    return graph.addEdge(1, 2, 5).addEdge(2, 3, 7, { mode: 'TRAIN' });
  };

  it('adds two-way connections', () => {
    const graph = small();
    expect(graph.neighbours(1).map((n) => n.to)).toEqual([2]);
    expect(graph.neighbours(2).map((n) => n.to)).toEqual([1, 3]);
    expect(graph.neighbours(3)).toEqual([{ to: 2, weight: 7, mode: 'TRAIN' }]);
  });

  it('blocks and unblocks both directions', () => {
    const graph = small();
    graph.setBlocked(2, 1, true);
    expect(graph.neighbours(1)).toEqual([]);
    expect(graph.neighbours(2).map((n) => n.to)).toEqual([3]);
    graph.setBlocked(1, 2, false);
    expect(graph.neighbours(1)).toHaveLength(1);
  });

  it('removes connections', () => {
    const graph = small();
    expect(graph.removeEdge(1, 2)).toBe(true);
    expect(graph.neighbours(1)).toEqual([]);
    expect(graph.removeEdge(1, 2)).toBe(false);
  });

  it('rejects invalid connections', () => {
    const graph = small();
    expect(() => graph.addEdge(1, 1, 2)).toThrow();
    expect(() => graph.addEdge(2, 1, 2)).toThrow(); // duplicate, reversed
    expect(() => graph.addEdge(1, 3, 0)).toThrow();
    expect(() => graph.addEdge(1, 3, -4)).toThrow();
    expect(() => graph.addEdge(1, 99, 4)).toThrow();
    expect(() => graph.neighbours(99)).toThrow();
  });

  it('is built from database rows', () => {
    const graph = buildGraph([{ id: 1 }, { id: 2 }], [{ from_id: 1, to_id: 2, time_min: 4, mode: 'CYCLE', blocked: false }]);
    expect(graph.neighbours(2)).toEqual([{ to: 1, weight: 4, mode: 'CYCLE' }]);
  });
});
