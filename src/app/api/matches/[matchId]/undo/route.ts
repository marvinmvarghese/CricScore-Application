import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { RpcMatchState } from "@/lib/types";
import { getErrorMessage } from "@/lib/error-message";

type RouteProps = {
  params: Promise<{
    matchId: string;
  }>;
};

export async function POST(_: Request, { params }: RouteProps) {
  try {
    const { matchId } = await params;
    const supabase = getSupabaseServerClient();

    const { data, error } = await supabase.rpc("undo_last_ball", {
      p_match_id: matchId,
    });

    if (error) {
      throw error;
    }

    return NextResponse.json({ match: data as RpcMatchState });
  } catch (error) {
    return NextResponse.json(
      {
        error: getErrorMessage(error, "Unable to undo the last delivery."),
      },
      { status: 400 },
    );
  }
}
