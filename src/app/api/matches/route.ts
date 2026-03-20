import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { matchFormSchema } from "@/lib/scoring";
import { createMatchId } from "@/lib/utils";
import { getErrorMessage } from "@/lib/error-message";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const payload = matchFormSchema.parse(body);
    const supabase = getSupabaseServerClient();
    let matchId: string | null = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const id = createMatchId();
      const { error } = await supabase.from("matches").insert({
        id,
        team_a: payload.teamA,
        team_b: payload.teamB,
        overs_limit: payload.oversLimit,
        total_runs: 0,
        wickets: 0,
        current_over: 0,
        current_ball: 0,
        current_striker_name: null,
        current_non_striker_name: null,
        current_bowler_name: null,
        status: "live",
        result_summary: null,
      });

      if (!error) {
        matchId = id;
        break;
      }

      if (error.code !== "23505") {
        throw error;
      }
    }

    if (!matchId) {
      throw new Error("Unable to generate a unique match URL.");
    }

    return NextResponse.json({ matchId });
  } catch (error) {
    return NextResponse.json(
      {
        error: getErrorMessage(error, "Unable to create the match."),
      },
      { status: 400 },
    );
  }
}
