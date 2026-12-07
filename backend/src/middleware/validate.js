// Every incoming payload is checked and trimmed here. Unknown fields are dropped,
// so a request can never set a role, an owner or a status by adding a field.
import { z } from 'zod';
import { AppError } from '../utils/errors.js';
import { isRealDate } from '../utils/dateTime.js';
import { normalizeIndianMobile } from '../utils/phone.js';

export function parse(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new AppError('VALIDATION_ERROR', 400, `${issue.path.join('.') || 'request'}: ${issue.message}`);
}

const text = (max = 200) => z.string().trim().max(max);
const requiredText = (max = 200) => text(max).min(1, 'is required');
const id = z.coerce.number().int().positive();
const email = z.string().trim().toLowerCase().email().max(200);
const password = z.string().min(8, 'must have at least 8 characters').max(72)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'must include a letter and a number');
const phone = z.string().transform((value, context) => {
  const normalized = normalizeIndianMobile(value);
  if (!normalized) context.addIssue({ code: z.ZodIssueCode.custom, message: 'must be a valid 10-digit Indian mobile number' });
  return normalized;
});
const date = z.string().refine(isRealDate, 'must be a real date (YYYY-MM-DD)');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be HH:MM');
const language = z.enum(['en', 'hi']);

const common = {
  full_name: requiredText(120),
  email,
  phone,
  password,
  language: language.default('en'),
  address: requiredText(300),
  area: requiredText(120),
  city: requiredText(80),
};

export const schemas = {
  id: z.object({ id }),
  // "admin" is not an accepted value: admins cannot be created through the API
  register: z.discriminatedUnion('role', [
    z.object({ role: z.literal('customer'), ...common, delivery_notes: text(500).default('') }),
    z.object({ role: z.literal('collector'), ...common, start_location_text: requiredText(200), capacity: z.coerce.number().int().min(1).max(500), experience: text(1000).default('') }),
  ]),
  login: z.object({ email, password: z.string().min(1).max(72) }),
  emailOnly: z.object({ email }),
  link: z.object({ token_hash: text(2000).optional(), access_token: z.string().max(5000).optional(), type: text(40).optional() }),
  resetPassword: z.object({ token_hash: text(2000).optional(), access_token: z.string().max(5000).optional(), type: text(40).optional(), password }),
  profile: z.object({ full_name: requiredText(120), phone, address: text(300), area: text(120), city: text(80), delivery_notes: text(500), language }).partial(),
  availability: z.object({ available: z.boolean() }),
  location: z.object({
    name: requiredText(120),
    type: z.enum(['HOME', 'STATION', 'OFFICE']),
    // picked on the map; the same Mumbai area the frontend accepts
    lat: z.number().min(18.5).max(19.8),
    lng: z.number().min(72.5).max(73.5),
  }),
  edge: z.object({ from_id: id, to_id: id, time_min: z.coerce.number().int().min(1).max(1440), mode: z.enum(['WALK', 'CYCLE', 'TRAIN']), blocked: z.boolean().default(false) }),
  edgePatch: z.object({ from_id: id, to_id: id, time_min: z.coerce.number().int().min(1).max(1440), mode: z.enum(['WALK', 'CYCLE', 'TRAIN']), blocked: z.boolean() }).partial(),
  order: z.object({
    pickup_location_id: id,
    destination_location_id: id,
    quantity: z.coerce.number().int().min(1).max(20),
    delivery_date: date,
    preferred_time: time,
    deadline_time: time,
    instructions: text(500).default(''),
  }),
  reason: z.object({ reason: requiredText(500) }),
  accountStatus: z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']) }),
  approveCollector: z.object({ start_location_id: id, capacity: z.coerce.number().int().min(1).max(500) }),
  assign: z.object({ collector_id: id }),
  deliveryStatus: z.object({ status: z.enum(['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED']), notes: text(300).default('') }),
  optimize: z.object({ date, start_time: time, use_two_opt: z.boolean().default(true), order_ids: z.array(id).max(300).default([]), collector_ids: z.array(id).max(100).default([]) }),
};
