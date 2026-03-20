"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn, formatBallLabel, formatOvers } from "@/lib/utils";
import {
  getEventSummary,
  isLegalDelivery,
  manualPlayerContextSchema,
  runsOffBat,
  scoringButtons,
} from "@/lib/scoring";
import type { BallRow, EditBallInput, MatchState, ScoreBallInput } from "@/lib/types";

type MatchShellProps = {
  initialState: MatchState;
  readOnly?: boolean;
};

type PlayerContext = {
  strikerName: string;
  nonStrikerName: string;
  bowlerName: string;
};

type BatStat = {
  runs: number;
  balls: number;
};

type BowlStat = {
  runs: number;
  balls: number;
  wickets: number;
};

function normalizeState(state: MatchState): MatchState {
  return {
    ...state,
    balls: Array.isArray(state.balls) ? state.balls : [],
  };
}

function deriveSuggestions(balls: BallRow[]) {
  const batters = new Set<string>();
  const bowlers = new Set<string>();
  for (const ball of balls) {
    if (ball.striker_name) {
      batters.add(ball.striker_name);
    }
    if (ball.non_striker_name) {
      batters.add(ball.non_striker_name);
    }
    if (ball.bowler_name) {
      bowlers.add(ball.bowler_name);
    }
  }
  return {
    batterNames: [...batters].sort((a, b) => a.localeCompare(b)),
    bowlerNames: [...bowlers].sort((a, b) => a.localeCompare(b)),
  };
}

function initialPlayerContext(state: MatchState): PlayerContext {
  return {
    strikerName: state.match.current_striker_name ?? "",
    nonStrikerName: state.match.current_non_striker_name ?? "",
    bowlerName: state.match.current_bowler_name ?? "",
  };
}

function computeNameStats(balls: BallRow[]) {
  const batting: Record<string, BatStat> = {};
  const bowling: Record<string, BowlStat> = {};
  let legalBalls = 0;

  const chronological = [...balls].sort((a, b) => a.event_index - b.event_index);
  for (const ball of chronological) {
    if (!batting[ball.striker_name]) {
      batting[ball.striker_name] = { runs: 0, balls: 0 };
    }
    if (!batting[ball.non_striker_name]) {
      batting[ball.non_striker_name] = { runs: 0, balls: 0 };
    }
    if (!bowling[ball.bowler_name]) {
      bowling[ball.bowler_name] = { runs: 0, balls: 0, wickets: 0 };
    }

    batting[ball.striker_name].runs += runsOffBat(ball);
    if (ball.extra_type !== "wide") {
      batting[ball.striker_name].balls += 1;
    }

    bowling[ball.bowler_name].runs += ball.runs;
    if (isLegalDelivery(ball.extra_type)) {
      bowling[ball.bowler_name].balls += 1;
      legalBalls += 1;
    }
    if (ball.is_wicket) {
      bowling[ball.bowler_name].wickets += 1;
    }
  }

  return { batting, bowling, legalBalls };
}

function getBaseRuns(ball: BallRow) {
  if (!ball.extra_type) {
    return ball.runs;
  }
  return Math.max(ball.runs - 1, 0);
}

function nextContextAfterBall(
  context: PlayerContext,
  payload: ScoreBallInput,
  matchBefore: MatchState["match"],
): PlayerContext {
  let striker = context.strikerName;
  let nonStriker = context.nonStrikerName;
  let bowler = context.bowlerName;

  const swapStrike = () => {
    const current = striker;
    striker = nonStriker;
    nonStriker = current;
  };

  const offBatRuns = payload.extraType === "wide" ? 0 : payload.runs;
  if (!payload.isWicket && offBatRuns % 2 === 1) {
    swapStrike();
  }

  if (payload.extraType === null && matchBefore.current_ball === 5) {
    swapStrike();
    bowler = "";
  }

  if (payload.isWicket) {
    striker = "";
  }

  return {
    strikerName: striker,
    nonStrikerName: nonStriker,
    bowlerName: bowler,
  };
}

export function MatchShell({ initialState, readOnly = false }: MatchShellProps) {
  const [state, setState] = useState(() => normalizeState(initialState));
  const [error, setError] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState(`/match/${initialState.match.id}`);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [context, setContext] = useState<PlayerContext>(() => initialPlayerContext(initialState));
  const [editDraft, setEditDraft] = useState<EditBallInput | null>(null);

  const refreshState = useCallback(async () => {
    const response = await fetch(`/api/matches/${state.match.id}/state`, { cache: "no-store" });
    if (!response.ok) {
      return;
    }
    const latest = (await response.json()) as MatchState;
    const normalized = normalizeState(latest);
    setState(normalized);
    setContext((current) => ({
      strikerName: current.strikerName || normalized.match.current_striker_name || "",
      nonStrikerName: current.nonStrikerName || normalized.match.current_non_striker_name || "",
      bowlerName: current.bowlerName || normalized.match.current_bowler_name || "",
    }));
  }, [state.match.id]);

  useEffect(() => {
    const normalized = normalizeState(initialState);
    setState(normalized);
    setContext(initialPlayerContext(normalized));
    setShareUrl(`/match/${normalized.match.id}`);
  }, [initialState]);

  useEffect(() => {
    setShareUrl(`${window.location.origin}/match/${state.match.id}`);
  }, [state.match.id]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel(`match:${state.match.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "matches", filter: `id=eq.${state.match.id}` },
        () => {
          void refreshState();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "balls", filter: `match_id=eq.${state.match.id}` },
        () => {
          void refreshState();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refreshState, state.match.id]);

  function validateContext() {
    const parsed = manualPlayerContextSchema.safeParse(context);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter valid player names.");
      return null;
    }
    return parsed.data;
  }

  async function scoreBall(payload: Pick<ScoreBallInput, "runs" | "isWicket" | "extraType">) {
    const validated = validateContext();
    if (!validated) {
      return;
    }

    setError(null);
    setIsSubmitting(true);
    const requestPayload: ScoreBallInput = {
      ...payload,
      strikerName: validated.strikerName,
      nonStrikerName: validated.nonStrikerName,
      bowlerName: validated.bowlerName,
    };

    try {
      const response = await fetch(`/api/matches/${state.match.id}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestPayload),
      });

      if (!response.ok) {
        const result = (await response.json()) as { error?: string };
        setError(result.error ?? "Unable to apply this ball.");
        return;
      }

      setContext((current) => nextContextAfterBall(current, requestPayload, state.match));
      await refreshState();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function undoLastBall() {
    setError(null);
    setIsSubmitting(true);
    try {
      const response = await fetch(`/api/matches/${state.match.id}/undo`, { method: "POST" });
      if (!response.ok) {
        const result = (await response.json()) as { error?: string };
        setError(result.error ?? "Unable to undo the last ball.");
        return;
      }
      await refreshState();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function saveEdit() {
    if (!editDraft) {
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const response = await fetch(`/api/matches/${state.match.id}/events`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editDraft),
      });

      if (!response.ok) {
        const result = (await response.json()) as { error?: string };
        setError(result.error ?? "Unable to edit this ball.");
        return;
      }

      setEditDraft(null);
      await refreshState();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function deleteBall(ballId: string) {
    setError(null);
    setIsSubmitting(true);
    try {
      const response = await fetch(`/api/matches/${state.match.id}/events`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ballId }),
      });

      if (!response.ok) {
        const result = (await response.json()) as { error?: string };
        setError(result.error ?? "Unable to delete this ball.");
        return;
      }

      await refreshState();
    } finally {
      setIsSubmitting(false);
    }
  }

  const hasFinished = state.match.status === "completed";
  const latestBallId = state.balls[0]?.id ?? null;
  const suggestions = deriveSuggestions(state.balls);
  const stats = computeNameStats(state.balls);
  const runRate = stats.legalBalls
    ? (state.match.total_runs / (stats.legalBalls / 6)).toFixed(2)
    : "0.00";
  const needsNewBatsman = !context.strikerName.trim() && state.balls.length > 0;
  const needsNewBowler = !context.bowlerName.trim() && state.balls.length > 0;

  return (
    <main className="min-h-screen px-4 py-4 sm:px-6">
      <datalist id={`batters-${state.match.id}`}>
        {suggestions.batterNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <datalist id={`bowlers-${state.match.id}`}>
        {suggestions.bowlerNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <div className="mx-auto grid w-full max-w-7xl gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <section className="space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pr-1">
          <div className="rounded-[1.7rem] border border-white/10 bg-white/8 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.22)] backdrop-blur sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-200/80">
                  Live Match
                </p>
                <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                  {state.match.team_a} vs {state.match.team_b}
                </h1>
                <p className="mt-2 text-sm text-slate-300">Share URL: {shareUrl}</p>
              </div>
              <div className="flex gap-2">
                <Link
                  href="/matches"
                  className="rounded-full border border-white/12 bg-white/8 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/12"
                >
                  Recent Matches
                </Link>
                <Link
                  href="/start"
                  className="rounded-full border border-white/12 bg-white/8 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/12"
                >
                  New
                </Link>
              </div>
            </div>

            <div className="mt-6 rounded-[1.5rem] bg-[linear-gradient(180deg,#17314a_0%,#102136_100%)] p-5 sm:p-6">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-sm uppercase tracking-[0.2em] text-slate-300">Score</p>
                  <p className="mt-3 text-6xl font-semibold tracking-tight text-white sm:text-7xl">
                    {state.match.total_runs}
                    <span className="text-3xl text-slate-200">/{state.match.wickets}</span>
                  </p>
                </div>
                <div className="rounded-2xl border border-emerald-400/20 bg-emerald-300/10 px-4 py-3">
                  <p className="text-xs uppercase tracking-[0.18em] text-emerald-200">Over</p>
                  <p className="mt-1 text-2xl font-semibold text-white">
                    {formatOvers(state.match.current_over, state.match.current_ball)}
                  </p>
                </div>
              </div>
              <div className="mt-4 grid gap-3 text-sm text-slate-300 sm:grid-cols-4">
                <div className="rounded-2xl border border-white/8 bg-white/8 p-4">
                  {state.match.overs_limit} overs
                </div>
                <div className="rounded-2xl border border-white/8 bg-white/8 p-4">
                  RR {runRate}
                </div>
                <div className="rounded-2xl border border-white/8 bg-white/8 p-4">
                  {state.match.status === "completed" ? "Completed" : "Live"}
                </div>
                <div className="rounded-2xl border border-white/8 bg-white/8 p-4">
                  {isSubmitting ? "Syncing..." : "Realtime"}
                </div>
              </div>
              {state.match.result_summary ? (
                <p className="mt-3 text-sm text-emerald-100">{state.match.result_summary}</p>
              ) : null}
            </div>
          </div>

          {!readOnly ? (
            <div className="rounded-[1.7rem] border border-white/10 bg-white/8 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.22)] backdrop-blur sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-200/80">
                Player Context
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <label className="text-sm text-slate-300">
                  Striker
                  <input
                    list={`batters-${state.match.id}`}
                    className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2 text-white"
                    value={context.strikerName}
                    onChange={(event) =>
                      setContext((current) => ({ ...current, strikerName: event.target.value }))
                    }
                    placeholder="Enter striker"
                  />
                </label>
                <label className="text-sm text-slate-300">
                  Non-striker
                  <input
                    list={`batters-${state.match.id}`}
                    className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2 text-white"
                    value={context.nonStrikerName}
                    onChange={(event) =>
                      setContext((current) => ({ ...current, nonStrikerName: event.target.value }))
                    }
                    placeholder="Enter non-striker"
                  />
                </label>
                <label className="text-sm text-slate-300">
                  Bowler
                  <input
                    list={`bowlers-${state.match.id}`}
                    className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2 text-white"
                    value={context.bowlerName}
                    onChange={(event) =>
                      setContext((current) => ({ ...current, bowlerName: event.target.value }))
                    }
                    placeholder="Enter bowler"
                  />
                </label>
              </div>

              {needsNewBatsman ? (
                <p className="mt-3 rounded-xl border border-amber-300/20 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">
                  Wicket recorded. Enter new striker name to continue.
                </p>
              ) : null}
              {needsNewBowler ? (
                <p className="mt-3 rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-100">
                  Over completed. Enter new bowler to continue the next over.
                </p>
              ) : null}

              <p className="mt-6 text-xs font-semibold uppercase tracking-[0.3em] text-amber-200/80">
                Scoring Controls
              </p>
              <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
                {scoringButtons.map((button) => (
                  <button
                    key={button.label}
                    type="button"
                    onClick={() => scoreBall(button.payload)}
                    disabled={isSubmitting || hasFinished}
                    className={cn(
                      "min-h-18 rounded-[1.2rem] border px-3 py-3 text-base font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
                      button.tone === "accent" &&
                        "border-amber-300/20 bg-amber-400/14 text-amber-50 hover:bg-amber-400/22",
                      button.tone === "warning" &&
                        "border-rose-300/18 bg-rose-400/12 text-rose-50 hover:bg-rose-400/18",
                      button.tone === "neutral" &&
                        "border-white/10 bg-white/8 text-white hover:bg-white/12",
                    )}
                  >
                    {button.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={undoLastBall}
                  disabled={isSubmitting || state.balls.length === 0}
                  className="rounded-full border border-white/12 bg-white/8 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/12 disabled:opacity-50"
                >
                  Undo Last Ball
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const latest = state.balls[0];
                    if (!latest) {
                      return;
                    }
                    setEditDraft({
                      ballId: latest.id,
                      runs: getBaseRuns(latest),
                      isWicket: latest.is_wicket,
                      extraType: latest.extra_type,
                      strikerName: latest.striker_name,
                      nonStrikerName: latest.non_striker_name,
                      bowlerName: latest.bowler_name,
                    });
                  }}
                  disabled={isSubmitting || state.balls.length === 0}
                  className="rounded-full border border-amber-300/20 bg-amber-400/14 px-4 py-2 text-sm font-semibold text-amber-50 transition hover:bg-amber-400/22 disabled:opacity-50"
                >
                  Edit Last Ball
                </button>
              </div>

              {editDraft ? (
                <div className="mt-5 rounded-2xl border border-white/10 bg-slate-950/55 p-4">
                  <p className="text-sm font-semibold text-white">Edit Delivery</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <label className="text-xs uppercase tracking-[0.16em] text-slate-400">
                      Runs
                      <input
                        type="number"
                        min={0}
                        max={6}
                        value={editDraft.runs}
                        onChange={(event) =>
                          setEditDraft((current) =>
                            current
                              ? { ...current, runs: Number(event.target.value) || 0 }
                              : current,
                          )
                        }
                        className="mt-2 w-full rounded-xl border border-white/10 bg-white/8 px-3 py-2 text-white"
                      />
                    </label>
                    <label className="text-xs uppercase tracking-[0.16em] text-slate-400">
                      Extra
                      <select
                        value={editDraft.extraType ?? "none"}
                        onChange={(event) =>
                          setEditDraft((current) =>
                            current
                              ? {
                                  ...current,
                                  extraType:
                                    event.target.value === "none"
                                      ? null
                                      : (event.target.value as "wide" | "no_ball"),
                                }
                              : current,
                          )
                        }
                        className="mt-2 w-full rounded-xl border border-white/10 bg-white/8 px-3 py-2 text-white"
                      >
                        <option value="none">None</option>
                        <option value="wide">Wide</option>
                        <option value="no_ball">No-ball</option>
                      </select>
                    </label>
                    <label className="text-xs uppercase tracking-[0.16em] text-slate-400">
                      Wicket
                      <select
                        value={editDraft.isWicket ? "yes" : "no"}
                        onChange={(event) =>
                          setEditDraft((current) =>
                            current ? { ...current, isWicket: event.target.value === "yes" } : current,
                          )
                        }
                        className="mt-2 w-full rounded-xl border border-white/10 bg-white/8 px-3 py-2 text-white"
                      >
                        <option value="no">No</option>
                        <option value="yes">Yes</option>
                      </select>
                    </label>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <input
                      list={`batters-${state.match.id}`}
                      value={editDraft.strikerName}
                      onChange={(event) =>
                        setEditDraft((current) =>
                          current ? { ...current, strikerName: event.target.value } : current,
                        )
                      }
                      className="rounded-xl border border-white/10 bg-white/8 px-3 py-2 text-sm text-white"
                      placeholder="Striker"
                    />
                    <input
                      list={`batters-${state.match.id}`}
                      value={editDraft.nonStrikerName}
                      onChange={(event) =>
                        setEditDraft((current) =>
                          current ? { ...current, nonStrikerName: event.target.value } : current,
                        )
                      }
                      className="rounded-xl border border-white/10 bg-white/8 px-3 py-2 text-sm text-white"
                      placeholder="Non-striker"
                    />
                    <input
                      list={`bowlers-${state.match.id}`}
                      value={editDraft.bowlerName}
                      onChange={(event) =>
                        setEditDraft((current) =>
                          current ? { ...current, bowlerName: event.target.value } : current,
                        )
                      }
                      className="rounded-xl border border-white/10 bg-white/8 px-3 py-2 text-sm text-white"
                      placeholder="Bowler"
                    />
                  </div>
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={saveEdit}
                      className="rounded-full border border-emerald-300/25 bg-emerald-400/15 px-4 py-2 text-sm font-semibold text-emerald-50"
                    >
                      Save Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditDraft(null)}
                      className="rounded-full border border-white/12 bg-white/8 px-4 py-2 text-sm font-semibold text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}

              {error ? (
                <p className="mt-4 rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
                  {error}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="rounded-[1.7rem] border border-white/10 bg-white/8 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.22)] backdrop-blur sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-200/80">
              Live Stats
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {Object.entries(stats.batting).map(([name, stat]) => (
                <div key={name} className="rounded-2xl border border-white/8 bg-white/6 p-3">
                  <p className="text-sm font-semibold text-white">{name}</p>
                  <p className="text-sm text-slate-300">
                    {stat.runs} ({stat.balls})
                  </p>
                </div>
              ))}
              {Object.entries(stats.bowling).map(([name, stat]) => (
                <div key={name} className="rounded-2xl border border-white/8 bg-white/6 p-3">
                  <p className="text-sm font-semibold text-white">{name}</p>
                  <p className="text-sm text-slate-300">
                    {stat.wickets}/{stat.runs} in{" "}
                    {formatOvers(Math.floor(stat.balls / 6), stat.balls % 6)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-[1.7rem] border border-white/10 bg-white/8 shadow-[0_24px_80px_rgba(0,0,0,0.22)] backdrop-blur lg:h-[calc(100vh-2rem)] lg:overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/8 px-5 py-4">
            <p className="text-sm font-semibold uppercase tracking-[0.22em] text-slate-300">
              Ball Log
            </p>
            <p className="text-xs text-slate-400">Latest first</p>
          </div>
          <div className="space-y-3 p-4 lg:h-[calc(100%-3.7rem)] lg:overflow-y-auto">
            {state.balls.length ? (
              state.balls.map((ball) => (
                <div
                  key={ball.id}
                  className={cn(
                    "rounded-2xl border bg-white/6 px-4 py-3",
                    latestBallId === ball.id
                      ? "border-amber-300/30 bg-amber-300/10"
                      : "border-white/8",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {formatBallLabel(ball.over_number, ball.ball_number)}
                      </p>
                      <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-400">
                        {ball.extra_type ? ball.extra_type.replace("_", "-") : "run"}{" "}
                        {ball.is_wicket ? "• wicket" : ""}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {ball.striker_name} / {ball.non_striker_name} • {ball.bowler_name}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="rounded-full border border-white/10 bg-white/8 px-3 py-1 text-sm font-semibold text-white">
                        {getEventSummary(ball)}
                      </div>
                      {!readOnly ? (
                        <button
                          type="button"
                          onClick={() =>
                            setEditDraft({
                              ballId: ball.id,
                              runs: getBaseRuns(ball),
                              isWicket: ball.is_wicket,
                              extraType: ball.extra_type,
                              strikerName: ball.striker_name,
                              nonStrikerName: ball.non_striker_name,
                              bowlerName: ball.bowler_name,
                            })
                          }
                          className="rounded-full border border-white/12 bg-white/8 px-3 py-1 text-xs font-semibold text-white"
                        >
                          Edit
                        </button>
                      ) : null}
                      {!readOnly ? (
                        <button
                          type="button"
                          onClick={() => void deleteBall(ball.id)}
                          className="rounded-full border border-rose-300/25 bg-rose-400/15 px-3 py-1 text-xs font-semibold text-rose-100"
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-white/10 bg-white/4 px-4 py-10 text-center text-sm text-slate-400">
                No deliveries yet. Enter striker, non-striker, and bowler to start scoring.
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
