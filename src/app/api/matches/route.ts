import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { matchFormSchema } from "@/lib/scoring";
import { createMatchId } from "@/lib/utils";
import { getErrorMessage } from "@/lib/error-message";
import { randomToken } from "@/lib/match-service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const payload = matchFormSchema.parse(body);
    const supabase = getSupabaseServerClient();
    let matchId: string | null = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const id = createMatchId();
      const creatorToken = randomToken();
      const scorerToken = randomToken();
      let scheduledAt: string | null = null;
      if (payload.scheduledAt?.trim()) {
        const parsedDate = new Date(payload.scheduledAt);
        if (!Number.isNaN(parsedDate.valueOf())) {
          scheduledAt = parsedDate.toISOString();
        }
      }
      const { error } = await supabase.from("matches").insert({
        id,
        title: payload.title?.trim() || null,
        team_a: payload.teamA,
        team_b: payload.teamB,
        tournament_name: payload.tournamentName?.trim() || null,
        scheduled_at: scheduledAt,
        overs_limit: payload.oversLimit,
        balls_per_over: payload.ballsPerOver,
        wickets_per_innings: payload.wicketsPerInnings,
        current_innings: 1,
        total_runs: 0,
        wickets: 0,
        current_over: 0,
        current_ball: 0,
        current_striker_name: null,
        current_non_striker_name: null,
        current_bowler_name: null,
        creator_token: creatorToken,
        scorer_token: scorerToken,
        status: "live",
        result_summary: null,
        team_a_runs: 0,
        team_a_wickets: 0,
        team_a_balls: 0,
        team_b_runs: 0,
        team_b_wickets: 0,
        team_b_balls: 0,
      });

      if (!error) {
        if (payload.tournamentName?.trim()) {
          const tournamentName = payload.tournamentName.trim();
          await supabase.from("tournaments").upsert({ name: tournamentName }, { onConflict: "name" });
          await supabase.from("tournament_fixtures").insert({
            tournament_name: tournamentName,
            match_id: id,
            scheduled_at: scheduledAt,
          });
        }
        matchId = `${id}:${creatorToken}:${scorerToken}`;
        break;
      }

      if (error.code !== "23505") {
        throw error;
      }
    }

    if (!matchId) {
      throw new Error("Unable to generate a unique match URL.");
    }

    const [id, creatorToken, scorerToken] = matchId.split(":");
    return NextResponse.json({
      matchId: id,
      creatorToken,
      scorerToken,
      editorUrl: `/match/${id}?editor=${creatorToken}`,
      scorerUrl: `/match/${id}?editor=${scorerToken}`,
      publicUrl: `/match/${id}`,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: getErrorMessage(error, "Unable to create the match."),
      },
      { status: 400 },
    );
  }
}
