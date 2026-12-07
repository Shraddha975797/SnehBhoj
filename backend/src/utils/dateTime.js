// Delivery dates and times are local India time.
const IST = 'Asia/Kolkata';

export function todayInIndia(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function toMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

// The moment `offset` minutes after `time` on `date`, as an ISO timestamp.
export function indiaTimestamp(date, time, offset = 0) {
  return new Date(new Date(`${date}T${time}:00+05:30`).getTime() + offset * 60000).toISOString();
}

export function isRealDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
