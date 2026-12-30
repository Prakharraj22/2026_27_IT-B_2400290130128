import { useEffect, useState } from 'react';
import { TrendingUp, MapPin, IndianRupee, Sparkles } from 'lucide-react';
import { Topbar } from '../../components/layout/Topbar';
import { Card, Badge, Skeleton } from '../../components/ui';
import { getMarket, type MarketReport } from '../../services/api/marketApi';

const lakhs = (amount: number) => (amount / 100000).toFixed(2);

export function Market() {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<MarketReport>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let active = true;
    getMarket(days)
      .then((data) => {
        if (active) setReport(data);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [days, attempt]);

  const { trending, emerging, locations, salaries } = report ?? {};
  const maxDemand = Math.max(1, ...(trending ?? []).map((t) => t.count));
  const [openedAt] = useState(Date.now);
  const stale = report?.updated && openedAt - Date.parse(report.updated) > 36 * 3600000;

  return (
    <div>
      <Topbar title="Market Intelligence" subtitle="Technology hiring in India" />
      <h1 className="mb-6 text-xl font-bold lg:hidden">Market Intelligence</h1>
      <Card className="p-5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <strong>India / IT jobs</strong>
          <div className="flex gap-2">
            {[7, 30, 90].map((n) => (
              <button
                key={n}
                aria-pressed={days === n}
                className="rounded-lg px-3 py-2 aria-pressed:bg-primary-600 aria-pressed:text-white"
                onClick={() => {
                  if (days !== n) {
                    setReport(undefined);
                    setError(false);
                    setDays(n);
                  }
                }}
              >
                {n} days
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 space-y-2" aria-live="polite">
          {error && (
            <button
              onClick={() => {
                setError(false);
                retry(attempt + 1);
              }}
            >
              Market data unavailable. Retry
            </button>
          )}
          {report && !report.configured && (
            <p>Adzuna updates are paused. API credentials are required on the server.</p>
          )}
          {(report?.failed || stale) && <p>Updates delayed. Showing the last available sample.</p>}
          {report?.updated && (
            <p>
              {report.total} distinct postings over {days} days ending{' '}
              {new Date(report.updated).toLocaleString('en-IN')}. Daily sample of up to 50 recent listings.
            </p>
          )}
          {report?.configured && !report.updated && <p>Waiting for the first successful import.</p>}
          {report?.updated && (
            <p>
              {report.comparable
                ? 'Changes compare counts with the preceding equal period where a baseline exists.'
                : 'Growth requires two consecutive periods of daily imports.'}
            </p>
          )}
          <a className="inline-block underline" href="https://www.adzuna.in/">
            The Adzuna API
          </a>
        </div>
      </Card>

      {!error && (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <TrendingUp className="h-4 w-4" /> Trending Skills
            </h2>
            {!trending ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <div className="space-y-3">
                {!trending.length && (
                  <p className="text-sm text-muted-light dark:text-muted-dark">
                    No skill trends were recorded in the last {days} days.
                  </p>
                )}
                {trending.map((s, i) => (
                  <div key={s.name + i} className="flex items-center gap-3">
                    <div className="w-28 shrink-0 text-sm text-ink-light dark:text-ink-dark">{s.name}</div>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-canvas-light dark:bg-white/5">
                      <div
                        className="h-full rounded-full bg-primary-500"
                        style={{ width: `${(s.count / maxDemand) * 100}%` }}
                      />
                    </div>
                    <span className="w-24 shrink-0 text-right text-xs font-medium tabular text-muted-light dark:text-muted-dark">
                      {s.count} postings
                      <br />
                      {s.change !== null && (s.change > 0 ? '+' : '') + s.change + '%'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="h-4 w-4" /> Emerging Technologies
            </h2>
            {!emerging ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {!emerging.length && <p className="text-sm">No verified increases yet.</p>}
                {emerging.map((e) => (
                  <Badge key={e} variant="ai">
                    {e}
                  </Badge>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <MapPin className="h-4 w-4" /> Location Trends
            </h2>
            {!locations ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <div className="space-y-3">
                {!locations.length && <p className="text-sm">No location samples yet.</p>}
                {locations.map((l) => (
                  <div key={l.location}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-ink-light dark:text-ink-dark">{l.location}</span>
                      <span className="tabular text-muted-light dark:text-muted-dark">{l.demand}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-canvas-light dark:bg-white/5">
                      <div
                        className="h-full rounded-full bg-primary-500"
                        style={{ width: `${(100 * l.demand) / Math.max(1, report?.total ?? 0)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5 lg:col-span-2">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <IndianRupee className="h-4 w-4" /> Salary benchmarks (INR lakh per year)
            </h2>
            {!salaries ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              <div className="overflow-x-auto">
                <p className="mb-3 text-xs">
                  Middle 50% and median of advertised salary midpoints. At least three disclosures per role
                  and location. Predicted salaries excluded.
                </p>
                {!salaries.length && <p className="text-sm">Insufficient disclosed salaries.</p>}
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border-light dark:border-border-dark text-left text-xs uppercase tracking-wide text-muted-light dark:text-muted-dark">
                      <th className="py-2 pr-4 font-medium">Role</th>
                      <th className="py-2 pr-4 font-medium">Range</th>
                      <th className="py-2 font-medium">Median</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salaries.map((s) => (
                      <tr
                        key={s.id}
                        className="border-b border-border-light dark:border-border-dark last:border-0"
                      >
                        <td className="py-2.5 pr-4 text-ink-light dark:text-ink-dark">
                          {s.role}
                          <span className="block text-xs text-muted-light dark:text-muted-dark">
                            {s.location} ({s.sample} postings)
                          </span>
                        </td>
                        <td className="py-2.5 pr-4 text-muted-light dark:text-muted-dark">
                          {lakhs(s.low)} - {lakhs(s.high)}
                        </td>
                        <td className="py-2.5 font-medium text-ink-light dark:text-ink-dark">
                          {lakhs(s.median)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
