import { NextResponse } from "next/server";
import { deleteBallSchema, editBallSchema, scoreBallSchema } from "@/lib/scoring";
import {
  appendBallEvent,
  deleteBallEvent,
  editBallEvent,
  ensureCanEdit,
  fetchRawMatch,
} from "@/lib/match-service";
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
    const editorToken = new URL(request.url).searchParams.get("editor");
    const match = await fetchRawMatch(matchId);
    ensureCanEdit(match, editorToken);
    const state = await appendBallEvent(matchId, payload);
    return NextResponse.json(state);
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
    const editorToken = new URL(request.url).searchParams.get("editor");
    const match = await fetchRawMatch(matchId);
    ensureCanEdit(match, editorToken);
    const state = await editBallEvent(matchId, payload);
    return NextResponse.json(state);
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
    const editorToken = new URL(request.url).searchParams.get("editor");
    const match = await fetchRawMatch(matchId);
    ensureCanEdit(match, editorToken);
    const state = await deleteBallEvent(matchId, payload.ballId);
    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json(
      {
        error: getErrorMessage(error, "Unable to delete this delivery."),
      },
      { status: 400 },
    );
  }
}
