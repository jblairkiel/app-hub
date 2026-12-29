import { useEffect, useMemo, useState } from 'react';
import SearchBar from './components/SearchBar';
import AppCard from './components/AppCard';

const POLL_INTERVAL_MS = 30_000;

export default function App() {
  const [apps, setApps] = useState([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);

  // Re-reads every app source on the server and re-checks each status right away.
  async function refresh() {
    setRefreshing(true);
    try {
      const res = await fetch('/api/apps/refresh', { method: 'POST' });
      if (!res.ok) throw new Error('Request failed');
      setApps(await res.json());
      setError(null);
      setUpdatedAt(new Date());
    } catch {
      setError('Could not refresh apps.');
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function fetchApps() {
      try {
        const res = await fetch('/api/apps');
        if (!res.ok) throw new Error('Request failed');
        const data = await res.json();
        if (!cancelled) {
          setApps(data);
          setError(null);
          setUpdatedAt(new Date());
        }
      } catch {
        if (!cancelled) setError('Could not load apps.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchApps();
    const interval = setInterval(fetchApps, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const categories = useMemo(() => {
    const counts = new Map();
    for (const app of apps) counts.set(app.category, (counts.get(app.category) || 0) + 1);
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [apps]);

  // If the chosen category disappears after a refresh, fall back to All.
  const activeCategory = category === 'All' || categories.some(([c]) => c === category) ? category : 'All';

  const visibleApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps
      .filter((app) => activeCategory === 'All' || app.category === activeCategory)
      .filter(
        (app) =>
          !q ||
          app.name.toLowerCase().includes(q) ||
          (app.description || '').toLowerCase().includes(q) ||
          app.category.toLowerCase().includes(q)
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [apps, query, activeCategory]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 px-6 py-6">
        <div className="mx-auto max-w-7xl">
          <h1 className="text-3xl font-semibold tracking-tight">App Hub</h1>
          <p className="mt-1 text-slate-400">Everything running on jblairkiel.com, in one place.</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <SearchBar value={query} onChange={setQuery} />
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing}
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm text-slate-200 transition hover:border-slate-500 hover:text-white disabled:opacity-60"
            >
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
            {updatedAt && (
              <span className="text-xs text-slate-500">
                Updated {updatedAt.toLocaleTimeString()}
              </span>
            )}
          </div>
          {categories.length > 1 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {[['All', apps.length], ...categories].map(([name, count]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setCategory(name)}
                  className={`rounded-full border px-3 py-1 text-xs transition ${
                    activeCategory === name
                      ? 'border-slate-300 bg-slate-100 text-slate-900'
                      : 'border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  {name} <span className="opacity-60">{count}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-6">
        {loading && <p className="text-slate-400">Loading apps…</p>}
        {error && <p className="text-red-400">{error}</p>}

        {!loading && !error && visibleApps.length === 0 && (
          <p className="text-slate-400">No apps match &ldquo;{query}&rdquo;.</p>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {visibleApps.map((app) => (
            <AppCard key={app.id} app={app} />
          ))}
        </div>
      </main>
    </div>
  );
}
