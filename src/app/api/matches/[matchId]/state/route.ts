import { NextResponse } from "next/server";
import { fetchMatchState } from "@/lib/supabase/queries";
import { getErrorMessage } from "@/lib/error-message";

type RouteProps = {
  params: Promise<{
    matchId: string;
  }>;
};

export async function GET(_: Request, { params }: RouteProps) {
  try {
    const { matchId } = await params;
    const state = await fetchMatchState(matchId);
    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json(
      {
        error: getErrorMessage(error, "Unable to load match state."),
      },
      { status: 400 },
    );
  }
}
