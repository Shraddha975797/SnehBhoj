// Each validator returns { field: translationKey | [translationKey, values] }.
// The backend must validate everything again.
import { LAT_RANGE, LNG_RANGE, MAX_TIFFINS_PER_ORDER, MIN_PASSWORD, TRAVEL_MODES } from './constants';
import { todayISO } from './format';

const text = (value) => String(value ?? '').trim();
const isPositiveInt = (value) => /^\d+$/.test(text(value)) && Number(value) > 0;
const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text(value));

/**
 * Returns the 10-digit Indian mobile number, or null.
 * Accepts spaces/dashes and a leading +91, 91 or 0. Other country codes are rejected.
 */
export function normalizeIndianMobile(value) {
  let digits = text(value).replace(/[\s()-]/g, '');
  if (digits.startsWith('+')) {
    if (!digits.startsWith('+91')) return null;
    digits = digits.slice(3);
  } else if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}
export const toE164 = (value) => `+91${normalizeIndianMobile(value)}`;

export const isStrongPassword = (value) => String(value).length >= MIN_PASSWORD && /[A-Za-z]/.test(value) && /\d/.test(value);

function requireFields(values, fields, errors = {}) {
  fields.forEach((field) => {
    if (!text(values[field])) errors[field] = 'validation.required';
  });
  return errors;
}

export function validatePasswords(values, errors = {}) {
  if (!isStrongPassword(values.password ?? '')) errors.password = 'validation.password';
  if (!values.confirm_password) errors.confirm_password = 'validation.required';
  else if (values.password !== values.confirm_password) errors.confirm_password = 'validation.match';
  return errors;
}

export function validateRegistration(values) {
  const errors = requireFields(values, ['full_name', 'address', 'area', 'city']);
  if (!isEmail(values.email)) errors.email = 'validation.email';
  if (!normalizeIndianMobile(values.phone)) errors.phone = 'validation.phone';
  validatePasswords(values, errors);
  if (values.role === 'collector') {
    if (!text(values.start_location_text)) errors.start_location_text = 'validation.required';
    if (!isPositiveInt(values.capacity)) errors.capacity = 'validation.positiveInt';
  }
  return errors;
}

export function validateEmailOnly(values) {
  return isEmail(values.email) ? {} : { email: 'validation.email' };
}

export function validateLogin(values) {
  const errors = validateEmailOnly(values);
  if (!values.password) errors.password = 'validation.required';
  return errors;
}

export function validateProfile(values) {
  const errors = requireFields(values, ['full_name', 'address', 'area', 'city']);
  if (!normalizeIndianMobile(values.phone)) errors.phone = 'validation.phone';
  return errors;
}

export function validateOrder(values, locationById) {
  const errors = requireFields(values, ['pickup_location_id', 'destination_location_id', 'delivery_date', 'preferred_time', 'deadline_time']);
  const pickup = locationById.get(Number(values.pickup_location_id));
  const destination = locationById.get(Number(values.destination_location_id));
  if (!errors.pickup_location_id && pickup?.type !== 'HOME') errors.pickup_location_id = 'validation.pickupHome';
  if (!errors.destination_location_id && destination?.type !== 'OFFICE') errors.destination_location_id = 'validation.destOffice';
  if (!isPositiveInt(values.quantity)) errors.quantity = 'validation.positiveInt';
  else if (Number(values.quantity) > MAX_TIFFINS_PER_ORDER) errors.quantity = ['validation.tooMany', { max: MAX_TIFFINS_PER_ORDER }];
  if (!errors.delivery_date && values.delivery_date < todayISO()) errors.delivery_date = 'validation.pastDate';
  if (!errors.deadline_time && !errors.preferred_time && values.deadline_time < values.preferred_time) errors.deadline_time = 'validation.deadlineAfter';
  return errors;
}

export function validateLocation(values, locations, editingId = null) {
  const errors = requireFields(values, ['name', 'type']);
  const name = text(values.name).toLowerCase();
  if (name && locations.some((l) => l.id !== editingId && l.name.toLowerCase() === name)) errors.name = 'validation.duplicateName';

  const inRange = (value, { min, max }) => text(value) !== '' && Number(value) >= min && Number(value) <= max;
  if (text(values.lat) === '' || text(values.lng) === '') errors.position = 'validation.position';
  else if (!inRange(values.lat, LAT_RANGE) || !inRange(values.lng, LNG_RANGE)) errors.position = 'validation.positionArea';
  return errors;
}

export function validateConnection(values, locations, edges, editingId = null) {
  const errors = requireFields(values, ['from_id', 'to_id']);
  const from = Number(values.from_id);
  const to = Number(values.to_id);
  if (!errors.from_id && !errors.to_id) {
    if (from === to) errors.to_id = 'validation.differentEnds';
    else if (edges.some((e) => e.id !== editingId && ((e.from_id === from && e.to_id === to) || (e.from_id === to && e.to_id === from)))) {
      errors.to_id = 'validation.duplicateEdge';
    }
  }
  if (!isPositiveInt(values.time_min)) errors.time_min = 'validation.positiveInt';
  if (!TRAVEL_MODES.includes(values.mode)) errors.mode = 'validation.required';
  return errors;
}

export const hasErrors = (errors) => Object.values(errors).some(Boolean);
