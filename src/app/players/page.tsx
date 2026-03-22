import Link from "next/link";
import { fetchPlayerCareerStats } from "@/lib/supabase/queries";

export const dynamic = "force-dynamic";

type Career = {
  name: string;
  battingRuns: number;
  battingBalls: number;
  wickets: number;
  bowlingRuns: number;
  matches: number;
};

export default async function PlayersPage() {
  const balls = await fetchPlayerCareerStats(1200);
  const map = new Map<string, Career>();

  for (const ball of balls) {
    if (!map.has(ball.striker_name)) {
      map.set(ball.striker_name, {
        name: ball.striker_name,
        battingRuns: 0,
        battingBalls: 0,
        wickets: 0,
        bowlingRuns: 0,
        matches: 0,
      });
    }
    if (!map.has(ball.bowler_name)) {
      map.set(ball.bowler_name, {
        name: ball.bowler_name,
        battingRuns: 0,
        battingBalls: 0,
        wickets: 0,
        bowlingRuns: 0,
        matches: 0,
      });
    }

    const batter = map.get(ball.striker_name)!;
    batter.battingRuns += ball.runs_bat;
    batter.battingBalls += 1;

    const bowler = map.get(ball.bowler_name)!;
    bowler.bowlingRuns += ball.runs_total;
    if (ball.is_wicket) bowler.wickets += 1;
  }

  const players = [...map.values()].sort((a, b) => b.battingRuns - a.battingRuns || b.wickets - a.wickets);

  return (
    <main className="min-h-screen px-4 py-6 sm:px-6">
      <div className="mx-auto w-full max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-200/80">Player Community</p>
            <h1 className="mt-2 text-3xl font-semibold text-white sm:text-4xl">Profiles, Career Stats, Badges</h1>
          </div>
          <div className="flex gap-2">
            <Link href="/matches" className="rounded-full border border-white/12 bg-white/8 px-4 py-2 text-sm font-semibold text-white">
              Matches
            </Link>
            <Link href="/tournaments" className="rounded-full border border-white/12 bg-white/8 px-4 py-2 text-sm font-semibold text-white">
              Tournaments
            </Link>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto rounded-[1.7rem] border border-white/10 bg-white/8 p-4 shadow-[0_24px_80px_rgba(0,0,0,0.22)] backdrop-blur">
          <table className="min-w-full text-sm text-slate-200">
            <thead>
              <tr className="border-b border-white/10 text-left text-xs uppercase tracking-[0.16em] text-slate-400">
                <th className="px-2 py-2">Player</th>
                <th className="px-2 py-2">Runs</th>
                <th className="px-2 py-2">Balls</th>
                <th className="px-2 py-2">SR</th>
                <th className="px-2 py-2">Wickets</th>
                <th className="px-2 py-2">Economy (approx)</th>
                <th className="px-2 py-2">Badges</th>
              </tr>
            </thead>
            <tbody>
              {players.map((player) => {
                const strikeRate = player.battingBalls
                  ? ((player.battingRuns / player.battingBalls) * 100).toFixed(2)
                  : "0.00";
                const economy = player.wickets
                  ? (player.bowlingRuns / Math.max(player.wickets, 1)).toFixed(2)
                  : player.bowlingRuns.toFixed(2);

                const badges: string[] = [];
                if (player.battingRuns >= 100) badges.push("Century Club");
                if (player.wickets >= 5) badges.push("Five-For");
                if (Number(strikeRate) >= 140 && player.battingBalls >= 30) badges.push("Power Hitter");
                if (!badges.length) badges.push("Rising Player");

                return (
                  <tr key={player.name} className="border-b border-white/5">
                    <td className="px-2 py-2 font-semibold text-white">{player.name}</td>
                    <td className="px-2 py-2">{player.battingRuns}</td>
                    <td className="px-2 py-2">{player.battingBalls}</td>
                    <td className="px-2 py-2">{strikeRate}</td>
                    <td className="px-2 py-2">{player.wickets}</td>
                    <td className="px-2 py-2">{economy}</td>
                    <td className="px-2 py-2">{badges.join(", ")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
