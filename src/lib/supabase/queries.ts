import type { MatchRow } from "@/lib/types";
import { fetchMatchState as fetchMatchStateFromService } from "@/lib/match-service";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function fetchMatchState(matchId: string) {
  return fetchMatchStateFromService(matchId);
}

export async function fetchRecentMatches(limit = 30) {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("matches")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }

  return (data ?? []) as MatchRow[];
}

export type TournamentRow = {
  name: string;
  matches: MatchRow[];
};

export async function fetchTournamentData() {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("matches")
    .select("*")
    .not("tournament_name", "is", null)
    .order("created_at", { ascending: false })
    .limit(300);

  if (error) {
    throw error;
  }

  const rows = (data ?? []) as MatchRow[];
  const grouped = new Map<string, MatchRow[]>();
  for (const row of rows) {
    const name = row.tournament_name?.trim();
    if (!name) continue;
    if (!grouped.has(name)) {
      grouped.set(name, []);
    }
    grouped.get(name)!.push(row);
  }

  return [...grouped.entries()].map(([name, matches]) => ({ name, matches }));
}

export async function fetchPlayerCareerStats(limit = 800) {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("balls")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }

  return (data ?? []) as {
    striker_name: string;
    bowler_name: string;
    runs_bat: number;
    runs_total: number;
    is_wicket: boolean;
  }[];
}
