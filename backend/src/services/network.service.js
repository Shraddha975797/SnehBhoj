// Places, connections and the graph built from them. Customers manage only their own places;
// shared network places and all connections belong to the admin.
import * as places from '../repositories/location.repository.js';
import { buildGraph } from '../dsa/Graph.js';
import { dijkstra } from '../dsa/dijkstra.js';
import { AppError, forbidden, invalid, invalidState, notFound } from '../utils/errors.js';

export async function loadGraph(db) {
  const [locations, edges] = [await places.all(db), await places.edges(db)];
  return buildGraph(locations, edges);
}

export const reachable = (graph, from, targets) => {
  const result = dijkstra(graph, from);
  return targets.every((target) => result.isReachable(target));
};

export const list = (db, user) => (user.role === 'admin' ? places.all(db) : places.ownedBy(db, user.public_id));
export const available = (db, user) => places.availableTo(db, user.public_id);

async function ownedLocation(db, user, id) {
  const location = await places.find(db, id);
  // other people's places are reported as missing
  if (!location || (user.role !== 'admin' && location.owner_id !== user.public_id)) {
    if (location && location.owner_id === null) throw forbidden('Shared network places are managed by the admin.');
    throw notFound('Location');
  }
  return location;
}

function checkType(user, type) {
  if (user.role === 'customer' && type === 'STATION') throw forbidden('Customers can add only homes and offices.');
}

export async function create(db, user, data) {
  checkType(user, data.type);
  const owner_id = user.role === 'admin' ? null : user.public_id;
  if (await places.nameTaken(db, owner_id, data.name)) throw invalidState('A location with this name already exists.');
  return places.insert(db, { ...data, owner_id });
}

export async function update(db, user, id, data) {
  const location = await ownedLocation(db, user, id);
  checkType(user, data.type);
  if (await places.nameTaken(db, location.owner_id, data.name, id)) throw invalidState('A location with this name already exists.');
  if (data.type !== location.type && (await places.inUse(db, id))) {
    throw new AppError('LOCATION_IN_USE', 409, 'The type cannot change while orders or collectors use this location.');
  }
  return places.update(db, id, data);
}

export async function remove(db, user, id) {
  await ownedLocation(db, user, id);
  if (await places.inUse(db, id)) throw new AppError('LOCATION_IN_USE', 409, 'This location is used by an order, collector or saved route.');
  await places.remove(db, id); // its connections go with it
  return { deleted: true };
}

// ---------- connections ----------
async function checkEdge(db, edge, exceptId = 0) {
  if (edge.from_id === edge.to_id) throw invalid('A connection must join two different locations.');
  const ends = await places.byIds(db, [edge.from_id, edge.to_id]);
  if (ends.length !== 2) throw invalid('Both ends of a connection must be existing locations.');
  if (await places.pairTaken(db, edge.from_id, edge.to_id, exceptId)) throw invalidState('These two locations are already connected.');
}

export const listEdges = (db) => places.edges(db);

export async function createEdge(db, data) {
  await checkEdge(db, data);
  return places.insertEdge(db, data);
}

export async function updateEdge(db, id, changes) {
  const current = await places.findEdge(db, id);
  if (!current) throw notFound('Connection');
  const merged = { ...current, ...changes };
  await checkEdge(db, merged, id);
  return places.updateEdge(db, id, merged);
}

export async function removeEdge(db, id) {
  if (!(await places.findEdge(db, id))) throw notFound('Connection');
  await places.removeEdge(db, id);
  return { deleted: true };
}
