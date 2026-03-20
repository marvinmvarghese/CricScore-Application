import Link from "next/link";
import { fetchRecentMatches } from "@/lib/supabase/queries";
import { formatOvers } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function RecentMatchesPage() {
  const matches = await fetchRecentMatches(50);

  return (
    <main className="min-h-screen px-4 py-6 sm:px-6">
      <div className="mx-auto w-full max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-200/80">
              Match History
            </p>
            <h1 className="mt-2 text-3xl font-semibold text-white sm:text-4xl">
              Recent Matches
            </h1>
          </div>
          <Link
            href="/start"
            className="rounded-full border border-white/12 bg-white/8 px-4 py-2 text-sm font-semibold text-white"
          >
            Start Match
          </Link>
        </div>

        <div className="mt-5 space-y-3">
          {matches.length ? (
            matches.map((match) => (
              <Link
                key={match.id}
                href={`/match/${match.id}`}
                className="block rounded-2xl border border-white/10 bg-white/8 p-4 transition hover:bg-white/12"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-lg font-semibold text-white">
                      {match.team_a} vs {match.team_b}
                    </p>
                    <p className="mt-1 text-sm text-slate-300">
                      {match.total_runs}/{match.wickets} •{" "}
                      {formatOvers(match.current_over, match.current_ball)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-400">
                      {match.status}
                    </p>
                    <p className="mt-1 text-sm text-slate-300">
                      {new Date(match.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              </Link>
            ))
          ) : (
            <div className="rounded-2xl border border-dashed border-white/10 bg-white/6 p-6 text-sm text-slate-300">
              No matches yet. Start one from the setup page.
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
