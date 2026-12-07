// A route is a list of tasks: { type: 'PICKUP' | 'DROP', orderId, location }.
import HashMap from './HashMap.js';

// Total travel time from `start` through every task in order. O(k).
export function routeCost(start, tasks, matrix) {
  let total = 0;
  let here = start;
  for (const task of tasks) {
    total += matrix.distance(here, task.location);
    here = task.location;
  }
  return total;
}

// Every delivery must come after its own pickup. O(k).
export function respectsPrecedence(tasks) {
  const collected = new HashMap();
  for (const task of tasks) {
    if (task.type === 'PICKUP') collected.set(task.orderId, true);
    else if (!collected.has(task.orderId)) return false;
  }
  return true;
}

// The comparison baseline: orders in the sequence they were created,
// each picked up and delivered before the next one starts.
export function naiveSequence(orders) {
  const tasks = [];
  for (const order of orders) {
    tasks.push({ type: 'PICKUP', orderId: order.id, location: order.pickup, deadline: order.deadline });
    tasks.push({ type: 'DROP', orderId: order.id, location: order.destination, deadline: order.deadline });
  }
  return tasks;
}
