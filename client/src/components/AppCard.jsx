import StatusBadge from './StatusBadge';

// One compact tile in the grid: icon and status on top, then name, category and a
// two-line description, with the hostname at the bottom.
export default function AppCard({ app }) {
  let host = app.url;
  try {
    host = new URL(app.url).hostname;
  } catch {
    // keep the raw url
  }

  return (
    <a
      href={app.url}
      target="_blank"
      rel="noopener noreferrer"
      title={app.description}
      className="group flex min-h-40 flex-col sm:aspect-square rounded-xl border border-slate-800 bg-slate-900/60 p-4 transition hover:-translate-y-0.5 hover:border-slate-600 hover:bg-slate-900"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-3xl leading-none">{app.icon || '🔗'}</span>
        <StatusBadge status={app.status} lastChecked={app.lastChecked} />
      </div>
      <h3 className="mt-3 truncate font-medium text-slate-100 group-hover:text-white">{app.name}</h3>
      <span className="mt-0.5 truncate text-[11px] uppercase tracking-wider text-slate-500">
        {app.category}
      </span>
      <p className="mt-2 line-clamp-2 text-xs text-slate-400">{app.description}</p>
      <span className="mt-auto truncate pt-2 text-[11px] text-slate-500">
        {host}
        {app.discovered && <span className="ml-1 text-amber-400/80">· found in nginx</span>}
      </span>
    </a>
  );
}
