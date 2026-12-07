export const LOCATION_TYPES = ['HOME', 'STATION', 'OFFICE'];
export const CUSTOMER_LOCATION_TYPES = ['HOME', 'OFFICE'];
export const TRAVEL_MODES = ['WALK', 'CYCLE', 'TRAIN'];

export const ROLES = { CUSTOMER: 'customer', ADMIN: 'admin', COLLECTOR: 'collector' };
export const HOME_FOR_ROLE = { customer: '/customer', admin: '/admin', collector: '/collector' };

export const ORDER_STATUSES = [
  'PENDING_APPROVAL', 'APPROVED', 'ASSIGNED', 'ROUTE_PLANNED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'REJECTED', 'CANCELLED',
];
// stages shown on the progress bar, in order
export const PROGRESS_STAGES = ['PENDING_APPROVAL', 'APPROVED', 'ASSIGNED', 'ROUTE_PLANNED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'];
export const ACTIVE_STATUSES = ['ASSIGNED', 'ROUTE_PLANNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'];
export const CLOSED_STATUSES = ['DELIVERED', 'REJECTED', 'CANCELLED'];
export const COLLECTOR_APPROVALS = ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'];

// The one step a collector may take next. The backend validates it again.
export const NEXT_COLLECTOR_STEP = {
  ASSIGNED: { status: 'PICKED_UP', action: 'collector.markPicked' },
  ROUTE_PLANNED: { status: 'PICKED_UP', action: 'collector.markPicked' },
  PICKED_UP: { status: 'OUT_FOR_DELIVERY', action: 'collector.markOut' },
  OUT_FOR_DELIVERY: { status: 'DELIVERED', action: 'collector.markDelivered' },
};

export const MAX_TIFFINS_PER_ORDER = 20;
export const MIN_PASSWORD = 8;

// Where the map opens when there is nothing to show yet.
export const MAP_CENTER = [19.076, 72.8777]; // Mumbai
export const MAP_ZOOM = 11;
// Accepted positions: the wider Mumbai region.
export const LAT_RANGE = { min: 18.5, max: 19.8 };
export const LNG_RANGE = { min: 72.5, max: 73.5 };

export const hasPosition = (location) => Number.isFinite(location?.lat) && Number.isFinite(location?.lng);
