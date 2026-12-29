import StatusBadge from './StatusBadge';

export default function AppCard({ app }) {
  return (
    <a
      href={app.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-slate-600 hover:bg-slate-900"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-2xl">{app.icon || '🔗'}</span>
        <StatusBadge status={app.status} lastChecked={app.lastChecked} />
      </div>
      <div>
        <h3 className="font-medium text-slate-100 group-hover:text-white">{app.name}</h3>
        <p className="mt-1 text-sm text-slate-400">{app.description}</p>
      </div>
      <span className="mt-auto text-xs text-slate-500">
        {new URL(app.url).hostname}
        {app.discovered && <span className="ml-2 text-amber-400/80">found in nginx</span>}
      </span>
    </a>
  );
}
