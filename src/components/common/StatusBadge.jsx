import { useTranslation } from 'react-i18next';

const TONES = {
  PENDING_APPROVAL: 'orange', APPROVED: 'teal', ASSIGNED: 'navy', ROUTE_PLANNED: 'navy', PICKED_UP: 'plum',
  OUT_FOR_DELIVERY: 'plum', DELIVERED: 'teal', REJECTED: 'red', CANCELLED: 'grey', PENDING_PICKUP: 'orange',
  PENDING: 'orange', SUSPENDED: 'red', ACTIVE: 'teal', AVAILABLE: 'teal', UNAVAILABLE: 'grey',
  HOME: 'teal', STATION: 'navy', OFFICE: 'plum', WALK: 'grey', CYCLE: 'teal', TRAIN: 'navy',
  BLOCKED: 'red', OPEN: 'teal', ON_TIME: 'teal', LATE: 'red', START: 'grey', PICKUP: 'teal', DROP: 'plum',
  VIA: 'grey', UNVERIFIED: 'orange', VERIFIED: 'teal',
};

export default function StatusBadge({ status, count }) {
  const { t } = useTranslation();
  return <span className={`badge badge--${TONES[status] ?? 'grey'}`}>{t(`status.${status}`, { count, defaultValue: status })}</span>;
}
