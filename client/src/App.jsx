import { useEffect, useMemo, useState } from 'react';
import SearchBar from './components/SearchBar';
import CategorySection from './components/CategorySection';

const POLL_INTERVAL_MS = 30_000;

export default function App() {
  const [apps, setApps] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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

  const categorizedApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? apps.filter(
          (app) =>
            app.name.toLowerCase().includes(q) ||
            app.description.toLowerCase().includes(q) ||
            app.category.toLowerCase().includes(q)
        )
      : apps;

    const groups = new Map();
    for (const app of filtered) {
      if (!groups.has(app.category)) groups.set(app.category, []);
      groups.get(app.category).push(app);
    }

    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([category, categoryApps]) => [
        category,
        categoryApps.sort((a, b) => a.name.localeCompare(b.name)),
      ]);
  }, [apps, query]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 px-6 py-8">
        <div className="mx-auto max-w-5xl">
          <h1 className="text-3xl font-semibold tracking-tight">App Hub</h1>
          <p className="mt-1 text-slate-400">Everything running on jblairkiel.com, in one place.</p>
          <div className="mt-6">
            <SearchBar value={query} onChange={setQuery} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        {loading && <p className="text-slate-400">Loading apps…</p>}
        {error && <p className="text-red-400">{error}</p>}

        {!loading && !error && categorizedApps.length === 0 && (
          <p className="text-slate-400">No apps match &ldquo;{query}&rdquo;.</p>
        )}

        <div className="space-y-10">
          {categorizedApps.map(([category, categoryApps]) => (
            <CategorySection key={category} category={category} apps={categoryApps} />
          ))}
        </div>
      </main>
    </div>
  );
}
