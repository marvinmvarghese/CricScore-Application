"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { ballSummary, isLegalDelivery } from "@/lib/match-engine";
import { editBallSchema, scoreBallSchema } from "@/lib/scoring";
import { cn, formatBallLabel } from "@/lib/utils";
import type { DismissalType, EditBallInput, ExtraType, MatchState } from "@/lib/types";

type MatchShellProps = {
  initialState: MatchState;
  canEdit: boolean;
  editorToken: string | null;
};

type PlayerContext = {
  strikerName: string;
  nonStrikerName: string;
  bowlerName: string;
};

type DeliveryDraft = {
  runs: number;
  extraType: ExtraType;
  totalRuns: number | null;
  isWicket: boolean;
  dismissalType: DismissalType | null;
  batsmanOutName: string | null;
  fielderName: string | null;
  shotZone: string | null;
};

const dismissalOptions: DismissalType[] = [
  "bowled",
  "caught",
  "lbw",
  "run_out",
  "stumped",
  "hit_wicket",
  "retired_out",
  "obstructing_field",
  "timed_out",
];

function normalizeState(state: MatchState): MatchState {
  return {
    ...state,
    balls: Array.isArray(state.balls) ? state.balls : [],
    commentary: Array.isArray(state.commentary) ? state.commentary : [],
  };
}

function initialContext(state: MatchState): PlayerContext {
  return {
    strikerName: state.currentContext.strikerName ?? "",
    nonStrikerName: state.currentContext.nonStrikerName ?? "",
    bowlerName: state.currentContext.bowlerName ?? "",
  };
}

function initialDraft(context: PlayerContext): DeliveryDraft {
  return {
    runs: 0,
    extraType: null,
    totalRuns: null,
    isWicket: false,
    dismissalType: null,
    batsmanOutName: context.strikerName || null,
    fielderName: null,
    shotZone: null,
  };
}

function LineChart({
  title,
  data,
  color,
}: {
  title: string;
  data: Array<{ x: number; y: number; label: string }>;
  color: string;
}) {
  const width = 620;
  const height = 210;
  const padding = 24;

  if (!data.length) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/6 p-4 text-sm text-slate-300">
        {title}: no data yet.
      </div>
    );
  }

  const maxX = Math.max(...data.map((item) => item.x), 1);
  const maxY = Math.max(...data.map((item) => item.y), 1);

  const points = data
    .map((item) => {
      const x = padding + (item.x / maxX) * (width - padding * 2);
      const y = height - padding - (item.y / maxY) * (height - padding * 2);
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div className="rounded-2xl border border-white/10 bg-white/6 p-4">
      <p className="mb-3 text-sm font-semibold text-white">{title}</p>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full">
        <rect x={0} y={0} width={width} height={height} rx={14} fill="rgba(255,255,255,0.04)" />
        <polyline fill="none" stroke={color} strokeWidth={3} points={points} />
      </svg>
    </div>
  );
}

export function MatchShell({ initialState, canEdit, editorToken }: MatchShellProps) {
  const [state, setState] = useState(() => normalizeState(initialState));
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [context, setContext] = useState<PlayerContext>(() => initialContext(initialState));
  const [draft, setDraft] = useState<DeliveryDraft>(() => initialDraft(initialContext(initialState)));
  const [editDraft, setEditDraft] = useState<EditBallInput | null>(null);

  const share = useMemo(() => {
    const base = typeof window === "undefined" ? "" : window.location.origin;
    return {
      publicUrl: `${base}/match/${state.match.id}`,
      scoreboardUrl: `${base}/match/${state.match.id}/scoreboard`,
      scorerUrl: `${base}/match/${state.match.id}?editor=${state.match.scorer_token}`,
    };
  }, [state.match.id, state.match.scorer_token]);

  const refreshState = useCallback(async () => {
    const response = await fetch(`/api/matches/${state.match.id}/state`, { cache: "no-store" });
    if (!response.ok) {
      return;
    }
    const latest = (await response.json()) as MatchState;
    const normalized = normalizeState(latest);
    setState(normalized);
    setContext((current) => ({
      strikerName: normalized.currentContext.strikerName ?? current.strikerName,
      nonStrikerName: normalized.currentContext.nonStrikerName ?? current.nonStrikerName,
      bowlerName: normalized.currentContext.bowlerName ?? current.bowlerName,
    }));
  }, [state.match.id]);

  useEffect(() => {
    const normalized = normalizeState(initialState);
    setState(normalized);
    const nextContext = initialContext(normalized);
    setContext(nextContext);
    setDraft(initialDraft(nextContext));
  }, [initialState]);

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

  useEffect(() => {
    if (state.currentContext.strikerName) {
      setContext((current) => ({ ...current, strikerName: state.currentContext.strikerName ?? current.strikerName }));
    }
    if (state.currentContext.nonStrikerName) {
      setContext((current) => ({
        ...current,
        nonStrikerName: state.currentContext.nonStrikerName ?? current.nonStrikerName,
      }));
    }
    if (state.currentContext.bowlerName) {
      setContext((current) => ({ ...current, bowlerName: state.currentContext.bowlerName ?? current.bowlerName }));
    }
  }, [
    state.currentContext.bowlerName,
    state.currentContext.nonStrikerName,
    state.currentContext.strikerName,
  ]);

  const needsNewBatsman = state.currentContext.needsNewBatsman;
  const needsNewBowler = state.currentContext.needsNewBowler;
  const hasContext =
    context.strikerName.trim().length > 0 &&
    context.nonStrikerName.trim().length > 0 &&
    context.bowlerName.trim().length > 0;

  const canScore = canEdit && !state.currentContext.matchCompleted && hasContext;
  const wicketOnLastBallPrompt = draft.isWicket && state.currentContext.overEndsOnNextLegalBall;

  const wormData = state.analytics.worm.map((item, index) => ({
    x: index + 1,
    y: item.runs,
    label: `${item.inningsNumber}.${index + 1}`,
  }));

  const manhattanData = state.analytics.manhattan.map((item, index) => ({
    x: index + 1,
    y: item.runs,
    label: `Ov ${item.over}`,
  }));

  const runRateData = state.analytics.runRateTrend.map((item, index) => ({
    x: index + 1,
    y: item.runRate,
    label: `Ov ${item.over}`,
  }));

  async function scoreBall() {
    setError(null);

    const parsed = scoreBallSchema.safeParse({
      runs: draft.runs,
      totalRuns: draft.totalRuns,
      isWicket: draft.isWicket,
      extraType: draft.extraType,
      dismissalType: draft.isWicket ? draft.dismissalType : null,
      batsmanOutName: draft.isWicket
        ? draft.batsmanOutName?.trim() || context.strikerName
        : null,
      fielderName: draft.dismissalType === "caught" ? draft.fielderName?.trim() || null : null,
      strikerName: context.strikerName,
      nonStrikerName: context.nonStrikerName,
      bowlerName: context.bowlerName,
      shotZone: draft.shotZone?.trim() || null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid delivery payload.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/matches/${state.match.id}/events?editor=${encodeURIComponent(editorToken ?? "")}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );

      const result = (await response.json()) as MatchState | { error?: string };
      if (!response.ok) {
        setError((result as { error?: string }).error ?? "Unable to score this ball.");
        return;
      }

      const next = normalizeState(result as MatchState);
      setState(next);
      setDraft(initialDraft(context));

      if (next.currentContext.needsNewBatsman) {
        setContext((current) => ({ ...current, strikerName: "" }));
      }
      if (next.currentContext.needsNewBowler) {
        setContext((current) => ({ ...current, bowlerName: "" }));
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function undoBall() {
    setError(null);
    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/matches/${state.match.id}/undo?editor=${encodeURIComponent(editorToken ?? "")}`,
        { method: "POST" },
      );

      const result = (await response.json()) as MatchState | { error?: string };
      if (!response.ok) {
        setError((result as { error?: string }).error ?? "Unable to undo the last delivery.");
        return;
      }

      setState(normalizeState(result as MatchState));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function saveEdit() {
    if (!editDraft) return;

    const parsed = editBallSchema.safeParse(editDraft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid edit payload.");
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/matches/${state.match.id}/events?editor=${encodeURIComponent(editorToken ?? "")}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );

      const result = (await response.json()) as MatchState | { error?: string };
      if (!response.ok) {
        setError((result as { error?: string }).error ?? "Unable to edit this ball.");
        return;
      }

      setEditDraft(null);
      setState(normalizeState(result as MatchState));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function deleteBall(ballId: string) {
    setError(null);
    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/matches/${state.match.id}/events?editor=${encodeURIComponent(editorToken ?? "")}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ballId }),
        },
      );
      const result = (await response.json()) as MatchState | { error?: string };
      if (!response.ok) {
        setError((result as { error?: string }).error ?? "Unable to delete this ball.");
        return;
      }

      setState(normalizeState(result as MatchState));
    } finally {
      setIsSubmitting(false);
    }
  }

  const latestBall = state.balls[0] ?? null;

  return (
    <main className="min-h-screen px-4 py-4 sm:px-6">
      <div className="mx-auto grid w-full max-w-7xl gap-4 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
        <section className="space-y-4">
          <div className="rounded-[1.7rem] border border-white/10 bg-white/8 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.22)] backdrop-blur sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-200/80">
                  {state.match.tournament_name ? `${state.match.tournament_name} • Live Match` : "Live Match"}
                </p>
                <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                  {state.match.team_a} vs {state.match.team_b}
                </h1>
                {state.match.title ? <p className="mt-2 text-sm text-slate-300">{state.match.title}</p> : null}
                <p className="mt-2 text-sm text-slate-300">Public: {share.publicUrl}</p>
                <p className="text-sm text-slate-300">Scorer: {share.scorerUrl}</p>
              </div>
              <div className="flex gap-2">
                <Link
                  href="/matches"
                  className="rounded-full border border-white/12 bg-white/8 px-4 py-2 text-sm font-semibold text-white"
                >
                  Match History
                </Link>
                <Link
                  href={`/match/${state.match.id}/scoreboard`}
                  className="rounded-full border border-white/12 bg-white/8 px-4 py-2 text-sm font-semibold text-white"
                >
                  Scorecard View
                </Link>
              </div>
            </div>

            <div className="mt-5 rounded-[1.4rem] bg-[linear-gradient(180deg,#17314a_0%,#102136_100%)] p-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {state.innings.map((inning) => (
                  <div key={inning.inningsNumber} className="rounded-2xl border border-white/10 bg-white/8 p-3">
                    <p className="text-xs uppercase tracking-[0.15em] text-slate-300">{inning.battingTeam}</p>
                    <p className="mt-1 text-2xl font-semibold text-white">
                      {inning.runs}/{inning.wickets}
                    </p>
                    <p className="text-sm text-slate-300">{inning.oversText} overs</p>
                    <p className="text-xs text-slate-400">RR {inning.runRate.toFixed(2)}</p>
                    {inning.requiredRate ? (
                      <p className="text-xs text-emerald-200">Req RR {inning.requiredRate.toFixed(2)}</p>
                    ) : null}
                  </div>
                ))}
              </div>
              {state.match.result_summary ? (
                <p className="mt-4 rounded-xl border border-emerald-300/20 bg-emerald-300/10 px-3 py-2 text-sm text-emerald-100">
                  {state.match.result_summary}
                </p>
              ) : null}
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/6 p-3">
                <p className="text-xs uppercase tracking-[0.15em] text-slate-400">Awards</p>
                <p className="mt-2 text-sm text-white">Player of the Match: {state.awards.playerOfMatch ?? "TBD"}</p>
                <p className="text-sm text-white">Best batsman: {state.awards.bestBatsman ?? "TBD"}</p>
                <p className="text-sm text-white">Best bowler: {state.awards.bestBowler ?? "TBD"}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/6 p-3">
                <p className="text-xs uppercase tracking-[0.15em] text-slate-400">Live Status</p>
                <p className="mt-2 text-sm text-white">Innings: {state.currentContext.inningsNumber}</p>
                <p className="text-sm text-white">Striker: {state.currentContext.strikerName ?? "Pending"}</p>
                <p className="text-sm text-white">Bowler: {state.currentContext.bowlerName ?? "Pending"}</p>
                <p className="text-sm text-white">Realtime: {isSubmitting ? "Syncing" : "Live"}</p>
              </div>
            </div>
          </div>

          {canEdit ? (
            <div className="rounded-[1.7rem] border border-white/10 bg-white/8 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.22)] backdrop-blur sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-200/80">Scoring Console</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <label className="text-sm text-slate-300">
                  Striker
                  <input
                    value={context.strikerName}
                    onChange={(event) =>
                      setContext((current) => ({ ...current, strikerName: event.target.value }))
                    }
                    className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2 text-white"
                  />
                </label>
                <label className="text-sm text-slate-300">
                  Non-striker
                  <input
                    value={context.nonStrikerName}
                    onChange={(event) =>
                      setContext((current) => ({ ...current, nonStrikerName: event.target.value }))
                    }
                    className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2 text-white"
                  />
                </label>
                <label className="text-sm text-slate-300">
                  Bowler
                  <input
                    value={context.bowlerName}
                    onChange={(event) =>
                      setContext((current) => ({ ...current, bowlerName: event.target.value }))
                    }
                    className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2 text-white"
                  />
                </label>
              </div>

              {needsNewBatsman ? (
                <p className="mt-3 rounded-xl border border-amber-300/20 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">
                  Enter next batsman name.
                </p>
              ) : null}
              {needsNewBowler ? (
                <p className="mt-3 rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-100">
                  Enter next bowler.
                </p>
              ) : null}

              <div className="mt-5 grid gap-3 sm:grid-cols-4">
                <label className="text-sm text-slate-300">
                  Runs (0-6)
                  <input
                    type="number"
                    min={0}
                    max={6}
                    value={draft.runs}
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, runs: Number(event.target.value) || 0 }))
                    }
                    className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2 text-white"
                  />
                </label>
                <label className="text-sm text-slate-300">
                  Extra
                  <select
                    value={draft.extraType ?? "none"}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        extraType:
                          event.target.value === "none"
                            ? null
                            : (event.target.value as Exclude<ExtraType, null>),
                        totalRuns:
                          event.target.value === "wide" || event.target.value === "no_ball"
                            ? current.totalRuns
                            : null,
                      }))
                    }
                    className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2 text-white"
                  >
                    <option value="none">None</option>
                    <option value="wide">Wide</option>
                    <option value="no_ball">No-ball</option>
                    <option value="bye">Bye</option>
                    <option value="leg_bye">Leg bye</option>
                  </select>
                </label>
                <label className="text-sm text-slate-300">
                  Wicket
                  <select
                    value={draft.isWicket ? "yes" : "no"}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        isWicket: event.target.value === "yes",
                        batsmanOutName:
                          event.target.value === "yes"
                            ? current.batsmanOutName ?? context.strikerName
                            : null,
                      }))
                    }
                    className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2 text-white"
                  >
                    <option value="no">No</option>
                    <option value="yes">Yes</option>
                  </select>
                </label>
                <label className="text-sm text-slate-300">
                  Shot zone
                  <input
                    value={draft.shotZone ?? ""}
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, shotZone: event.target.value || null }))
                    }
                    placeholder="Midwicket"
                    className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2 text-white"
                  />
                </label>
              </div>

              {draft.extraType === "wide" || draft.extraType === "no_ball" ? (
                <div className="mt-4 rounded-2xl border border-amber-300/25 bg-amber-300/10 p-4">
                  <p className="text-sm text-amber-100">Enter total runs taken on this delivery.</p>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={draft.totalRuns ?? ""}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        totalRuns: Number(event.target.value) || 0,
                      }))
                    }
                    className="mt-2 w-44 rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2 text-white"
                  />
                </div>
              ) : null}

              {draft.isWicket ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <label className="text-sm text-slate-300">
                    Dismissal type
                    <select
                      value={draft.dismissalType ?? ""}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          dismissalType: (event.target.value as DismissalType) || null,
                        }))
                      }
                      className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2 text-white"
                    >
                      <option value="">Select</option>
                      {dismissalOptions.map((option) => (
                        <option key={option} value={option}>
                          {option.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm text-slate-300">
                    Batsman out
                    <input
                      value={draft.batsmanOutName ?? context.strikerName}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          batsmanOutName: event.target.value || null,
                        }))
                      }
                      className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2 text-white"
                    />
                  </label>
                  {draft.dismissalType === "caught" ? (
                    <label className="text-sm text-slate-300">
                      Fielder
                      <input
                        value={draft.fielderName ?? ""}
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            fielderName: event.target.value || null,
                          }))
                        }
                        className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2 text-white"
                      />
                    </label>
                  ) : null}
                </div>
              ) : null}

              {wicketOnLastBallPrompt ? (
                <p className="mt-4 rounded-xl border border-cyan-300/25 bg-cyan-300/10 px-3 py-2 text-sm text-cyan-100">
                  Last ball wicket flow: first enter next batsman, then next bowler, then resume scoring.
                </p>
              ) : null}

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!canScore || isSubmitting}
                  onClick={() => void scoreBall()}
                  className="rounded-full border border-emerald-300/25 bg-emerald-400/16 px-5 py-2 text-sm font-semibold text-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Record Ball
                </button>
                <button
                  type="button"
                  disabled={state.balls.length === 0 || isSubmitting}
                  onClick={() => void undoBall()}
                  className="rounded-full border border-white/15 bg-white/10 px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Undo Last Ball
                </button>
                <button
                  type="button"
                  disabled={state.balls.length === 0 || isSubmitting}
                  onClick={() => {
                    if (!latestBall) return;
                    setEditDraft({
                      ballId: latestBall.id,
                      runs: latestBall.extra_type === null ? latestBall.runs_total : Math.min(latestBall.runs_total, 6),
                      totalRuns:
                        latestBall.extra_type === "wide" || latestBall.extra_type === "no_ball"
                          ? latestBall.runs_total
                          : null,
                      isWicket: latestBall.is_wicket,
                      extraType: latestBall.extra_type,
                      dismissalType: latestBall.dismissal_type,
                      batsmanOutName: latestBall.batsman_out_name,
                      fielderName: latestBall.fielder_name,
                      strikerName: latestBall.striker_name,
                      nonStrikerName: latestBall.non_striker_name,
                      bowlerName: latestBall.bowler_name,
                      shotZone: latestBall.shot_zone,
                    });
                  }}
                  className="rounded-full border border-amber-300/25 bg-amber-300/16 px-5 py-2 text-sm font-semibold text-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Edit Last Ball
                </button>
              </div>

              {editDraft ? (
                <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/55 p-4">
                  <p className="text-sm font-semibold text-white">Edit Delivery</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <input
                      type="number"
                      min={0}
                      max={6}
                      value={editDraft.runs}
                      onChange={(event) =>
                        setEditDraft((current) =>
                          current ? { ...current, runs: Number(event.target.value) || 0 } : current,
                        )
                      }
                      className="rounded-xl border border-white/10 bg-white/8 px-3 py-2 text-white"
                    />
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
                                    : (event.target.value as Exclude<ExtraType, null>),
                              }
                            : current,
                        )
                      }
                      className="rounded-xl border border-white/10 bg-white/8 px-3 py-2 text-white"
                    >
                      <option value="none">None</option>
                      <option value="wide">Wide</option>
                      <option value="no_ball">No-ball</option>
                      <option value="bye">Bye</option>
                      <option value="leg_bye">Leg bye</option>
                    </select>
                    <select
                      value={editDraft.isWicket ? "yes" : "no"}
                      onChange={(event) =>
                        setEditDraft((current) =>
                          current ? { ...current, isWicket: event.target.value === "yes" } : current,
                        )
                      }
                      className="rounded-xl border border-white/10 bg-white/8 px-3 py-2 text-white"
                    >
                      <option value="no">No wicket</option>
                      <option value="yes">Wicket</option>
                    </select>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => void saveEdit()}
                      className="rounded-full border border-emerald-300/25 bg-emerald-400/15 px-4 py-2 text-sm font-semibold text-emerald-50"
                    >
                      Save Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditDraft(null)}
                      className="rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-semibold text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}

              {error ? (
                <p className="mt-4 rounded-xl border border-rose-300/25 bg-rose-400/12 px-3 py-2 text-sm text-rose-100">
                  {error}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="rounded-[1.7rem] border border-white/10 bg-white/8 p-5 text-sm text-slate-200 shadow-[0_24px_80px_rgba(0,0,0,0.22)] backdrop-blur">
              View-only mode. Use a scorer link to edit this match.
            </div>
          )}

          <div className="rounded-[1.7rem] border border-white/10 bg-white/8 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.22)] backdrop-blur sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-200/80">Scorecard</p>
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/6 p-3">
                <p className="text-sm font-semibold text-white">Batting</p>
                <div className="mt-2 max-h-52 overflow-y-auto text-sm text-slate-200">
                  {state.battingScorecard.map((row) => (
                    <div key={`${row.inningsNumber}-${row.name}`} className="mb-2 flex justify-between gap-2">
                      <span>
                        {row.name} {row.out ? `(${row.dismissalText})` : "*"}
                      </span>
                      <span>
                        {row.runs} ({row.balls}) • 4s {row.fours} • 6s {row.sixes} • SR {row.strikeRate}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/6 p-3">
                <p className="text-sm font-semibold text-white">Bowling</p>
                <div className="mt-2 max-h-52 overflow-y-auto text-sm text-slate-200">
                  {state.bowlingScorecard.map((row) => (
                    <div key={`${row.inningsNumber}-${row.name}`} className="mb-2 flex justify-between gap-2">
                      <span>{row.name}</span>
                      <span>
                        {row.oversText} • M {row.maidens} • R {row.runs} • W {row.wickets} • Eco {row.economy}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-3 rounded-2xl border border-white/10 bg-white/6 p-3 text-sm text-slate-200">
              <p className="font-semibold text-white">Fall of wickets</p>
              <p className="mt-1">
                {state.fallOfWickets.length
                  ? state.fallOfWickets
                      .map((item) => `${item.wicket}-${item.score} (${item.batter})`)
                      .join(", ")
                  : "No wickets yet."}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <LineChart title="Run Progression (Worm)" data={wormData} color="#60a5fa" />
            <LineChart title="Runs Per Over (Manhattan)" data={manhattanData} color="#facc15" />
            <LineChart title="Run Rate Trend" data={runRateData} color="#34d399" />
            <div className="rounded-2xl border border-white/10 bg-white/6 p-4">
              <p className="mb-2 text-sm font-semibold text-white">Wagon Wheel (shot zones)</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {state.analytics.wagonWheel.length ? (
                  state.analytics.wagonWheel.map((zone) => (
                    <div key={zone.zone} className="rounded-xl border border-white/10 bg-white/8 p-2 text-sm text-slate-200">
                      {zone.zone}: {zone.runs} runs ({zone.balls} balls)
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-slate-300">No shot data yet.</p>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-[1.7rem] border border-white/10 bg-white/8 shadow-[0_24px_80px_rgba(0,0,0,0.22)] backdrop-blur lg:h-[calc(100vh-2rem)] lg:overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/8 px-5 py-4">
            <p className="text-sm font-semibold uppercase tracking-[0.22em] text-slate-300">Ball-by-Ball</p>
            <p className="text-xs text-slate-400">Latest first</p>
          </div>
          <div className="space-y-3 p-4 lg:h-[calc(100%-3.7rem)] lg:overflow-y-auto">
            {state.balls.length ? (
              state.balls.map((ball) => (
                <div
                  key={ball.id}
                  className={cn(
                    "rounded-2xl border bg-white/6 px-4 py-3",
                    latestBall?.id === ball.id ? "border-amber-300/30 bg-amber-300/10" : "border-white/8",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-white">
                        Inn {ball.innings_number} • {formatBallLabel(ball.over_number, ball.ball_number)}
                      </p>
                      <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-400">
                        {ball.extra_type ? ball.extra_type.replace("_", "-") : "run"}
                        {ball.is_wicket ? " • wicket" : ""}
                        {!isLegalDelivery(ball.extra_type) ? " • extra ball" : ""}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {ball.striker_name} / {ball.non_striker_name} • {ball.bowler_name}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="rounded-full border border-white/10 bg-white/8 px-3 py-1 text-sm font-semibold text-white">
                        {ballSummary(ball)}
                      </div>
                      {canEdit ? (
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
                  <p className="mt-2 text-xs text-slate-300">{ball.commentary}</p>
                </div>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-white/10 bg-white/4 px-4 py-10 text-center text-sm text-slate-400">
                No deliveries yet.
              </div>
            )}

            <div className="rounded-2xl border border-white/8 bg-white/6 p-4">
              <p className="text-sm font-semibold text-white">Live Commentary</p>
              <div className="mt-2 max-h-52 space-y-1 overflow-y-auto text-sm text-slate-200">
                {state.commentary.length ? (
                  state.commentary.map((line, index) => <p key={`${line}-${index}`}>{line}</p>)
                ) : (
                  <p className="text-slate-300">Commentary will appear ball-by-ball.</p>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
