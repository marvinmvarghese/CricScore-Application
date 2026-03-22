import { notFound } from "next/navigation";
import { deriveMatchState, isLegalDelivery, splitRuns } from "@/lib/match-engine";
import type { BallRow, EditBallInput, MatchRow, MatchState, ScoreBallInput } from "@/lib/types";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const EVENT_LIMIT = 400;

export function normalizeName(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function randomToken() {
  return crypto.randomUUID().replace(/-/g, "");
}

export async function fetchRawMatch(matchId: string): Promise<MatchRow> {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase.from("matches").select("*").eq("id", matchId).single();
  if (error || !data) {
    notFound();
  }
  return data as MatchRow;
}

export async function fetchRawBalls(matchId: string): Promise<BallRow[]> {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("balls")
    .select("*")
    .eq("match_id", matchId)
    .order("event_index", { ascending: false })
    .limit(EVENT_LIMIT);

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => normalizeBallRow(row as Record<string, unknown>));
}

function normalizeBallRow(row: Record<string, unknown>): BallRow {
  const extraType =
    row.extra_type === "wide" ||
    row.extra_type === "no_ball" ||
    row.extra_type === "bye" ||
    row.extra_type === "leg_bye"
      ? row.extra_type
      : null;

  const legacyRuns = typeof row.runs === "number" ? row.runs : 0;
  const runsTotal = typeof row.runs_total === "number" ? row.runs_total : legacyRuns;
  const runsBat =
    typeof row.runs_bat === "number"
      ? row.runs_bat
      : extraType === "wide" || extraType === "bye" || extraType === "leg_bye"
        ? 0
        : extraType === "no_ball"
          ? Math.max(runsTotal - 1, 0)
          : runsTotal;

  return {
    id: String(row.id ?? ""),
    match_id: String(row.match_id ?? ""),
    event_index: typeof row.event_index === "number" ? row.event_index : 0,
    innings_number: typeof row.innings_number === "number" ? row.innings_number : 1,
    over_number: typeof row.over_number === "number" ? row.over_number : 0,
    ball_number: typeof row.ball_number === "number" ? row.ball_number : 1,
    runs_total: runsTotal,
    runs_bat: runsBat,
    wides:
      typeof row.wides === "number"
        ? row.wides
        : extraType === "wide"
          ? runsTotal
          : 0,
    no_balls:
      typeof row.no_balls === "number"
        ? row.no_balls
        : extraType === "no_ball"
          ? 1
          : 0,
    byes:
      typeof row.byes === "number"
        ? row.byes
        : extraType === "bye"
          ? runsTotal
          : 0,
    leg_byes:
      typeof row.leg_byes === "number"
        ? row.leg_byes
        : extraType === "leg_bye"
          ? runsTotal
          : 0,
    is_wicket: Boolean(row.is_wicket),
    dismissal_type:
      row.dismissal_type === "bowled" ||
      row.dismissal_type === "caught" ||
      row.dismissal_type === "lbw" ||
      row.dismissal_type === "run_out" ||
      row.dismissal_type === "stumped" ||
      row.dismissal_type === "hit_wicket" ||
      row.dismissal_type === "retired_out" ||
      row.dismissal_type === "obstructing_field" ||
      row.dismissal_type === "timed_out"
        ? row.dismissal_type
        : null,
    batsman_out_name: typeof row.batsman_out_name === "string" ? row.batsman_out_name : null,
    fielder_name: typeof row.fielder_name === "string" ? row.fielder_name : null,
    extra_type: extraType,
    striker_name: String(row.striker_name ?? "Striker"),
    non_striker_name: String(row.non_striker_name ?? "Non-striker"),
    bowler_name: String(row.bowler_name ?? "Bowler"),
    shot_zone: typeof row.shot_zone === "string" ? row.shot_zone : null,
    commentary: typeof row.commentary === "string" ? row.commentary : null,
    created_at: typeof row.created_at === "string" ? row.created_at : new Date(0).toISOString(),
  };
}

export async function fetchMatchState(matchId: string): Promise<MatchState> {
  const [match, balls] = await Promise.all([fetchRawMatch(matchId), fetchRawBalls(matchId)]);
  return deriveMatchState(match, balls);
}

export function ensureCanEdit(match: MatchRow, editorToken: string | null) {
  if (!editorToken) {
    throw new Error("Editing is restricted. Use a valid scorer link.");
  }
  if (editorToken !== match.creator_token && editorToken !== match.scorer_token) {
    throw new Error("Invalid scorer token.");
  }
}

function assertPlayerContext(expected: MatchState["currentContext"], payload: ScoreBallInput) {
  const striker = normalizeName(payload.strikerName);
  const nonStriker = normalizeName(payload.nonStrikerName);
  const bowler = normalizeName(payload.bowlerName);

  if (striker.toLowerCase() === nonStriker.toLowerCase()) {
    throw new Error("Striker and non-striker must be different.");
  }

  if (expected.strikerName && normalizeName(expected.strikerName).toLowerCase() !== striker.toLowerCase()) {
    throw new Error(`Expected striker ${expected.strikerName}.`);
  }

  if (
    expected.nonStrikerName &&
    normalizeName(expected.nonStrikerName).toLowerCase() !== nonStriker.toLowerCase()
  ) {
    throw new Error(`Expected non-striker ${expected.nonStrikerName}.`);
  }

  if (expected.bowlerName && normalizeName(expected.bowlerName).toLowerCase() !== bowler.toLowerCase()) {
    throw new Error(`Expected bowler ${expected.bowlerName}.`);
  }
}

function inningsResult(match: MatchRow, state: MatchState) {
  const first = state.innings.find((item) => item.inningsNumber === 1);
  const second = state.innings.find((item) => item.inningsNumber === 2);

  if (!first) {
    return { status: "live" as MatchRow["status"], summary: null as string | null };
  }

  if (!second) {
    return {
      status: "innings_break" as MatchRow["status"],
      summary: `${match.team_a} ${first.runs}/${first.wickets} (${first.oversText})`,
    };
  }

  const target = first.runs + 1;
  const secondBallsLeft = match.overs_limit * match.balls_per_over - second.legalBalls;

  if (second.runs >= target) {
    const wicketsLeft = match.wickets_per_innings - second.wickets;
    return {
      status: "completed" as MatchRow["status"],
      summary: `${match.team_b} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? "" : "s"}`,
    };
  }

  const chaseDone =
    second.legalBalls >= match.overs_limit * match.balls_per_over ||
    second.wickets >= match.wickets_per_innings ||
    secondBallsLeft <= 0;

  if (chaseDone) {
    if (second.runs === first.runs) {
      return {
        status: "completed" as MatchRow["status"],
        summary: `Match tied at ${first.runs}`,
      };
    }
    const margin = first.runs - second.runs;
    return {
      status: "completed" as MatchRow["status"],
      summary: `${match.team_a} won by ${margin} run${margin === 1 ? "" : "s"}`,
    };
  }

  return {
    status: "live" as MatchRow["status"],
    summary: `${match.team_b} need ${target - second.runs} runs from ${secondBallsLeft} balls`,
  };
}

export async function recomputeAndPersistMatch(matchId: string): Promise<MatchState> {
  const supabase = getSupabaseServerClient();
  const [match, balls] = await Promise.all([fetchRawMatch(matchId), fetchRawBalls(matchId)]);
  const state = deriveMatchState(match, balls);

  const first = state.innings.find((item) => item.inningsNumber === 1);
  const second = state.innings.find((item) => item.inningsNumber === 2);
  const activeInnings = state.innings.find((item) => item.inningsNumber === state.currentContext.inningsNumber);
  const result = inningsResult(match, state);

  const { error } = await supabase
    .from("matches")
    .update({
      current_innings: state.currentContext.inningsNumber,
      current_striker_name: state.currentContext.strikerName,
      current_non_striker_name: state.currentContext.nonStrikerName,
      current_bowler_name: state.currentContext.bowlerName,
      current_over: activeInnings ? Math.floor(activeInnings.legalBalls / match.balls_per_over) : 0,
      current_ball: activeInnings ? activeInnings.legalBalls % match.balls_per_over : 0,
      total_runs: activeInnings?.runs ?? 0,
      wickets: activeInnings?.wickets ?? 0,
      team_a_runs: first?.runs ?? 0,
      team_a_wickets: first?.wickets ?? 0,
      team_a_balls: first?.legalBalls ?? 0,
      team_b_runs: second?.runs ?? 0,
      team_b_wickets: second?.wickets ?? 0,
      team_b_balls: second?.legalBalls ?? 0,
      status: result.status,
      result_summary: result.summary,
    })
    .eq("id", matchId);

  if (error) {
    throw error;
  }

  const updatedMatch = await fetchRawMatch(matchId);
  return { ...state, match: updatedMatch };
}

function contextForInsert(match: MatchRow, state: MatchState, payload: ScoreBallInput) {
  if (state.currentContext.matchCompleted) {
    throw new Error("Match already completed.");
  }

  assertPlayerContext(state.currentContext, payload);

  const inning = state.innings.find((item) => item.inningsNumber === state.currentContext.inningsNumber);
  const legalBalls = inning?.legalBalls ?? 0;
  const legal = isLegalDelivery(payload.extraType);

  return {
    inningsNumber: state.currentContext.inningsNumber,
    overNumber: Math.floor(legalBalls / match.balls_per_over),
    ballNumber: legal ? (legalBalls % match.balls_per_over) + 1 : (legalBalls % match.balls_per_over) + 1,
  };
}

function commentaryForInput(input: ScoreBallInput, overNumber: number, ballNumber: number) {
  if (input.isWicket) {
    const outName = input.batsmanOutName ?? input.strikerName;
    const dismissal = input.dismissalType?.replaceAll("_", " ") ?? "out";
    if (input.dismissalType === "caught" && input.fielderName) {
      return `${overNumber}.${ballNumber} WICKET! ${outName} c ${input.fielderName} b ${input.bowlerName}`;
    }
    return `${overNumber}.${ballNumber} WICKET! ${outName} ${dismissal}`;
  }

  if (input.extraType === "wide" || input.extraType === "no_ball") {
    return `${overNumber}.${ballNumber} ${input.totalRuns ?? 1} ${input.extraType.replaceAll("_", "-")}`;
  }

  return `${overNumber}.${ballNumber} ${input.runs} run${input.runs === 1 ? "" : "s"}`;
}

export async function appendBallEvent(matchId: string, payload: ScoreBallInput) {
  const supabase = getSupabaseServerClient();
  const state = await fetchMatchState(matchId);
  const match = state.match;

  const derived = splitRuns(payload);
  const context = contextForInsert(match, state, payload);

  const cleanStriker = normalizeName(payload.strikerName);
  const cleanNonStriker = normalizeName(payload.nonStrikerName);
  const cleanBowler = normalizeName(payload.bowlerName);

  const { error } = await supabase.from("balls").insert({
    match_id: matchId,
    innings_number: context.inningsNumber,
    over_number: context.overNumber,
    ball_number: context.ballNumber,
    runs: derived.runsTotal,
    runs_total: derived.runsTotal,
    runs_bat: derived.runsBat,
    wides: derived.wides,
    no_balls: derived.noBalls,
    byes: derived.byes,
    leg_byes: derived.legByes,
    is_wicket: payload.isWicket,
    dismissal_type: payload.dismissalType,
    batsman_out_name: payload.batsmanOutName ? normalizeName(payload.batsmanOutName) : null,
    fielder_name: payload.fielderName ? normalizeName(payload.fielderName) : null,
    extra_type: payload.extraType,
    striker_name: cleanStriker,
    non_striker_name: cleanNonStriker,
    bowler_name: cleanBowler,
    shot_zone: payload.shotZone?.trim() || null,
    commentary: commentaryForInput(payload, context.overNumber, context.ballNumber),
  });

  if (error) {
    throw error;
  }

  return recomputeAndPersistMatch(matchId);
}

export async function undoLastBall(matchId: string) {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("balls")
    .select("id")
    .eq("match_id", matchId)
    .order("event_index", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (data?.id) {
    const { error: deleteError } = await supabase.from("balls").delete().eq("id", data.id);
    if (deleteError) {
      throw deleteError;
    }
  }

  return recomputeAndPersistMatch(matchId);
}

export async function editBallEvent(matchId: string, payload: EditBallInput) {
  const supabase = getSupabaseServerClient();
  const derived = splitRuns(payload);

  const { error } = await supabase
    .from("balls")
    .update({
      runs: derived.runsTotal,
      runs_total: derived.runsTotal,
      runs_bat: derived.runsBat,
      wides: derived.wides,
      no_balls: derived.noBalls,
      byes: derived.byes,
      leg_byes: derived.legByes,
      is_wicket: payload.isWicket,
      dismissal_type: payload.dismissalType,
      batsman_out_name: payload.batsmanOutName ? normalizeName(payload.batsmanOutName) : null,
      fielder_name: payload.fielderName ? normalizeName(payload.fielderName) : null,
      extra_type: payload.extraType,
      striker_name: normalizeName(payload.strikerName),
      non_striker_name: normalizeName(payload.nonStrikerName),
      bowler_name: normalizeName(payload.bowlerName),
      shot_zone: payload.shotZone?.trim() || null,
    })
    .eq("id", payload.ballId)
    .eq("match_id", matchId);

  if (error) {
    throw error;
  }

  const state = await recomputeAndPersistMatch(matchId);

  const ordered = [...state.balls].sort((a, b) => a.event_index - b.event_index);
  const ball = ordered.find((item) => item.id === payload.ballId);
  if (!ball) {
    throw new Error("Ball not found.");
  }

  const newCommentary = commentaryForInput(
    payload,
    ball.over_number,
    ball.ball_number,
  );

  const { error: commentaryError } = await supabase
    .from("balls")
    .update({
      commentary: newCommentary,
      innings_number: ball.innings_number,
      over_number: ball.over_number,
      ball_number: ball.ball_number,
    })
    .eq("id", payload.ballId)
    .eq("match_id", matchId);

  if (commentaryError) {
    throw commentaryError;
  }

  return recomputeAndPersistMatch(matchId);
}

export async function deleteBallEvent(matchId: string, ballId: string) {
  const supabase = getSupabaseServerClient();
  const { error } = await supabase.from("balls").delete().eq("id", ballId).eq("match_id", matchId);
  if (error) {
    throw error;
  }
  return recomputeAndPersistMatch(matchId);
}
