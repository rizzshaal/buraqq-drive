import { formatStatusLabel } from '../utils/format';

export default function StatusBadge({ status }) {
  const safeStatus = (status || 'offline').toLowerCase();
  return <span className={`badge badge-${safeStatus}`}>{formatStatusLabel(safeStatus)}</span>;
}
