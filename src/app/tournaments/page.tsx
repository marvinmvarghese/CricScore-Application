import Link from "next/link";
import { fetchTournamentData } from "@/lib/supabase/queries";
import { formatOvers } from "@/lib/utils";

export const dynamic = "force-dynamic";

type TableRow = {
  team: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  points: number;
  runsFor: number;
  ballsFaced: number;
  runsAgainst: number;
  ballsBowled: number;
};

function nrr(row: TableRow, ballsPerOver = 6) {
  const forRate = row.ballsFaced > 0 ? (row.runsFor / row.ballsFaced) * ballsPerOver : 0;
  const againstRate = row.ballsBowled > 0 ? (row.runsAgainst / row.ballsBowled) * ballsPerOver : 0;
  return Number((forRate - againstRate).toFixed(3));
}

export default async function TournamentPage() {
  const tournaments = await fetchTournamentData();

  return (
    <main className="min-h-screen px-4 py-6 sm:px-6">
      <div className="mx-auto w-full max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-200/80">
              Tournament Center
            </p>
            <h1 className="mt-2 text-3xl font-semibold text-white sm:text-4xl">Points, NRR, Fixtures</h1>
          </div>
          <div className="flex gap-2">
            <Link href="/matches" className="rounded-full border border-white/12 bg-white/8 px-4 py-2 text-sm font-semibold text-white">
              Matches
            </Link>
            <Link href="/players" className="rounded-full border border-white/12 bg-white/8 px-4 py-2 text-sm font-semibold text-white">
              Players
            </Link>
          </div>
        </div>

        {tournaments.length ? (
          tournaments.map((tournament) => {
            const tableMap = new Map<string, TableRow>();

            for (const match of tournament.matches) {
              const teamA = match.team_a;
              const teamB = match.team_b;

              if (!tableMap.has(teamA)) {
                tableMap.set(teamA, {
                  team: teamA,
                  played: 0,
                  won: 0,
                  lost: 0,
                  tied: 0,
                  points: 0,
                  runsFor: 0,
                  ballsFaced: 0,
                  runsAgainst: 0,
                  ballsBowled: 0,
                });
              }
              if (!tableMap.has(teamB)) {
                tableMap.set(teamB, {
                  team: teamB,
                  played: 0,
                  won: 0,
                  lost: 0,
                  tied: 0,
                  points: 0,
                  runsFor: 0,
                  ballsFaced: 0,
                  runsAgainst: 0,
                  ballsBowled: 0,
                });
              }

              const rowA = tableMap.get(teamA)!;
              const rowB = tableMap.get(teamB)!;

              const ballsA = match.team_a_balls;
              const ballsB = match.team_b_balls;

              rowA.runsFor += match.team_a_runs;
              rowA.ballsFaced += ballsA;
              rowA.runsAgainst += match.team_b_runs;
              rowA.ballsBowled += ballsB;

              rowB.runsFor += match.team_b_runs;
              rowB.ballsFaced += ballsB;
              rowB.runsAgainst += match.team_a_runs;
              rowB.ballsBowled += ballsA;

              if (match.status === "completed") {
                rowA.played += 1;
                rowB.played += 1;

                if (match.team_a_runs > match.team_b_runs) {
                  rowA.won += 1;
                  rowA.points += 2;
                  rowB.lost += 1;
                } else if (match.team_b_runs > match.team_a_runs) {
                  rowB.won += 1;
                  rowB.points += 2;
                  rowA.lost += 1;
                } else {
                  rowA.tied += 1;
                  rowB.tied += 1;
                  rowA.points += 1;
                  rowB.points += 1;
                }
              }
            }

            const rows = [...tableMap.values()].sort(
              (a, b) => b.points - a.points || nrr(b) - nrr(a) || b.won - a.won,
            );

            return (
              <section key={tournament.name} className="rounded-[1.7rem] border border-white/10 bg-white/8 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.22)] backdrop-blur">
                <h2 className="text-2xl font-semibold text-white">{tournament.name}</h2>

                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-full text-sm text-slate-200">
                    <thead>
                      <tr className="border-b border-white/10 text-left text-xs uppercase tracking-[0.16em] text-slate-400">
                        <th className="px-2 py-2">Team</th>
                        <th className="px-2 py-2">P</th>
                        <th className="px-2 py-2">W</th>
                        <th className="px-2 py-2">L</th>
                        <th className="px-2 py-2">T</th>
                        <th className="px-2 py-2">Pts</th>
                        <th className="px-2 py-2">NRR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.team} className="border-b border-white/5">
                          <td className="px-2 py-2 font-semibold text-white">{row.team}</td>
                          <td className="px-2 py-2">{row.played}</td>
                          <td className="px-2 py-2">{row.won}</td>
                          <td className="px-2 py-2">{row.lost}</td>
                          <td className="px-2 py-2">{row.tied}</td>
                          <td className="px-2 py-2">{row.points}</td>
                          <td className="px-2 py-2">{nrr(row)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4">
                  <p className="text-sm font-semibold text-white">Fixtures and Results</p>
                  <div className="mt-2 space-y-2">
                    {tournament.matches.map((match) => (
                      <Link
                        key={match.id}
                        href={`/match/${match.id}`}
                        className="flex flex-wrap items-center justify-between rounded-xl border border-white/10 bg-white/6 px-3 py-2 text-sm text-slate-200"
                      >
                        <span>
                          {match.team_a} vs {match.team_b}
                        </span>
                        <span>
                          {match.team_a_runs}/{match.team_a_wickets} ({formatOvers(Math.floor(match.team_a_balls / match.balls_per_over), match.team_a_balls % match.balls_per_over)})
                          {" "}
                          -
                          {" "}
                          {match.team_b_runs}/{match.team_b_wickets} ({formatOvers(Math.floor(match.team_b_balls / match.balls_per_over), match.team_b_balls % match.balls_per_over)})
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              </section>
            );
          })
        ) : (
          <div className="rounded-2xl border border-dashed border-white/10 bg-white/6 p-6 text-sm text-slate-300">
            No tournaments yet. Add a tournament name while creating matches.
          </div>
        )}
      </div>
    </main>
  );
}
