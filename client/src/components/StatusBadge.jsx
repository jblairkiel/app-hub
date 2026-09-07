const STYLES = {
  online: { dot: 'bg-emerald-500', label: 'Online' },
  offline: { dot: 'bg-red-500', label: 'Offline' },
  unknown: { dot: 'bg-slate-500', label: 'Checking…' },
};

export default function StatusBadge({ status, lastChecked }) {
  const { dot, label } = STYLES[status] || STYLES.unknown;
  const title = lastChecked
    ? `Last checked ${new Date(lastChecked).toLocaleTimeString()}`
    : undefined;

  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-400" title={title}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}
