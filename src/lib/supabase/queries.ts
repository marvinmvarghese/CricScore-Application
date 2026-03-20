import { notFound } from "next/navigation";
import type { BallRow, MatchRow, MatchState } from "@/lib/types";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function fetchMatchState(matchId: string): Promise<MatchState> {
  const supabase = getSupabaseServerClient();

  const [{ data: match, error: matchError }, { data: balls, error: ballsError }] =
    await Promise.all([
      supabase.from("matches").select("*").eq("id", matchId).single(),
      supabase
        .from("balls")
        .select("*")
        .eq("match_id", matchId)
        .order("event_index", { ascending: false })
        .limit(120),
    ]);

  if (matchError || !match) {
    notFound();
  }

  if (ballsError) {
    throw ballsError;
  }

  return {
    match: match as MatchRow,
    balls: (balls ?? []) as BallRow[],
  };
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
