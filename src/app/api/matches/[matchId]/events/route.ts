import { NextResponse } from "next/server";
import { deleteBallSchema, editBallSchema, scoreBallSchema } from "@/lib/scoring";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { RpcMatchState } from "@/lib/types";
import { getErrorMessage } from "@/lib/error-message";

type RouteProps = {
  params: Promise<{
    matchId: string;
  }>;
};

export async function POST(request: Request, { params }: RouteProps) {
  try {
    const body = await request.json();
    const payload = scoreBallSchema.parse(body);
    const { matchId } = await params;
    const supabase = getSupabaseServerClient();

    const { data, error } = await supabase.rpc("apply_ball_event", {
      p_match_id: matchId,
      p_runs: payload.runs,
      p_is_wicket: payload.isWicket,
      p_extra_type: payload.extraType,
      p_striker_name: payload.strikerName,
      p_non_striker_name: payload.nonStrikerName,
      p_bowler_name: payload.bowlerName,
    });

    if (error) {
      throw error;
    }

    return NextResponse.json({ match: data as RpcMatchState });
  } catch (error) {
    return NextResponse.json(
      {
        error: getErrorMessage(error, "Unable to apply the scoring event."),
      },
      { status: 400 },
    );
  }
}

export async function PATCH(request: Request, { params }: RouteProps) {
  try {
    const body = await request.json();
    const payload = editBallSchema.parse(body);
    const { matchId } = await params;
    const supabase = getSupabaseServerClient();

    const { data, error } = await supabase.rpc("edit_ball_event", {
      p_match_id: matchId,
      p_ball_id: payload.ballId,
      p_runs: payload.runs,
      p_is_wicket: payload.isWicket,
      p_extra_type: payload.extraType,
      p_striker_name: payload.strikerName,
      p_non_striker_name: payload.nonStrikerName,
      p_bowler_name: payload.bowlerName,
    });

    if (error) {
      throw error;
    }

    return NextResponse.json({ match: data as RpcMatchState });
  } catch (error) {
    return NextResponse.json(
      {
        error: getErrorMessage(error, "Unable to edit this delivery."),
      },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request, { params }: RouteProps) {
  try {
    const body = await request.json();
    const payload = deleteBallSchema.parse(body);
    const { matchId } = await params;
    const supabase = getSupabaseServerClient();

    const { data, error } = await supabase.rpc("delete_ball_event", {
      p_match_id: matchId,
      p_ball_id: payload.ballId,
    });

    if (error) {
      throw error;
    }

    return NextResponse.json({ match: data as RpcMatchState });
  } catch (error) {
    return NextResponse.json(
      {
        error: getErrorMessage(error, "Unable to delete this delivery."),
      },
      { status: 400 },
    );
  }
}
