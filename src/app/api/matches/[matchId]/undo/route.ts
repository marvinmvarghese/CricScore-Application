import { NextResponse } from "next/server";
import { ensureCanEdit, fetchRawMatch, undoLastBall } from "@/lib/match-service";
import { getErrorMessage } from "@/lib/error-message";

type RouteProps = {
  params: Promise<{
    matchId: string;
  }>;
};

export async function POST(request: Request, { params }: RouteProps) {
  try {
    const { matchId } = await params;
    const editorToken = new URL(request.url).searchParams.get("editor");
    const match = await fetchRawMatch(matchId);
    ensureCanEdit(match, editorToken);
    const state = await undoLastBall(matchId);
    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json(
      {
        error: getErrorMessage(error, "Unable to undo the last delivery."),
      },
      { status: 400 },
    );
  }
}
