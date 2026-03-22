"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { ballSummary } from "@/lib/match-engine";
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

function buildContext(state: MatchState): PlayerContext {
  return {
    strikerName: state.currentContext.strikerName ?? "",
    nonStrikerName: state.currentContext.nonStrikerName ?? "",
    bowlerName: state.currentContext.bowlerName ?? "",
  };
}

function buildDraft(context: PlayerContext): DeliveryDraft {
  return {
    runs: 0,
    extraType: null,
    totalRuns: null,
    isWicket: false,
    dismissalType: null,
    batsmanOutName: context.strikerName || null,
    fielderName: null,
  };
}

function contextStorageKey(matchId: string) {
  return `cricscore-context-${matchId}`;
}

export function MatchShell({ initialState, canEdit, editorToken }: MatchShellProps) {
  const [state, setState] = useState(() => normalizeState(initialState));
  const [context, setContext] = useState<PlayerContext>(() => buildContext(initialState));
  const [draft, setDraft] = useState<DeliveryDraft>(() => buildDraft(buildContext(initialState)));
  const [editDraft, setEditDraft] = useState<EditBallInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const shareUrl = useMemo(() => {
    const base = typeof window === "undefined" ? "" : window.location.origin;
    return {
      publicUrl: `${base}/match/${state.match.id}`,
      scorerUrl: `${base}/match/${state.match.id}?editor=${state.match.scorer_token}`,
    };
  }, [state.match.id, state.match.scorer_token]);

  const hydrateContext = useCallback(
    (nextState: MatchState) => {
      const serverContext = buildContext(nextState);
      let localContext: PlayerContext | null = null;

      if (typeof window !== "undefined") {
        const stored = window.localStorage.getItem(contextStorageKey(nextState.match.id));
        if (stored) {
          try {
            const parsed = JSON.parse(stored) as Partial<PlayerContext>;
            localContext = {
              strikerName: typeof parsed.strikerName === "string" ? parsed.strikerName : "",
              nonStrikerName: typeof parsed.nonStrikerName === "string" ? parsed.nonStrikerName : "",
              bowlerName: typeof parsed.bowlerName === "string" ? parsed.bowlerName : "",
            };
          } catch {
            localContext = null;
          }
        }
      }

      return {
        strikerName: serverContext.strikerName || localContext?.strikerName || "",
        nonStrikerName: serverContext.nonStrikerName || localContext?.nonStrikerName || "",
        bowlerName: serverContext.bowlerName || localContext?.bowlerName || "",
      };
    },
    [],
  );

  const refreshState = useCallback(async () => {
    const response = await fetch(`/api/matches/${state.match.id}/state`, { cache: "no-store" });
    if (!response.ok) return;
    const latest = normalizeState((await response.json()) as MatchState);
    setState(latest);
    setContext(hydrateContext(latest));
  }, [hydrateContext, state.match.id]);

  useEffect(() => {
    const next = normalizeState(initialState);
    setState(next);
    const hydrated = hydrateContext(next);
    setContext(hydrated);
    setDraft(buildDraft(hydrated));
  }, [hydrateContext, initialState]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(contextStorageKey(state.match.id), JSON.stringify(context));
  }, [context, state.match.id]);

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

  const canScore =
    canEdit &&
    !state.currentContext.matchCompleted &&
    context.strikerName.trim() &&
    context.nonStrikerName.trim() &&
    context.bowlerName.trim();

  const needsNewBatsman = state.currentContext.needsNewBatsman;
  const needsNewBowler = state.currentContext.needsNewBowler;

  async function submitDelivery() {
    setError(null);
    const payload = {
      runs: draft.runs,
      totalRuns: draft.totalRuns,
      isWicket: draft.isWicket,
      extraType: draft.extraType,
      dismissalType: draft.isWicket ? draft.dismissalType : null,
      batsmanOutName: draft.isWicket ? draft.batsmanOutName?.trim() || context.strikerName : null,
      fielderName: draft.dismissalType === "caught" ? draft.fielderName?.trim() || null : null,
      strikerName: context.strikerName,
      nonStrikerName: context.nonStrikerName,
      bowlerName: context.bowlerName,
      shotZone: null,
    };

    const parsed = scoreBallSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid delivery.");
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
      const nextContext = hydrateContext(next);
      if (next.currentContext.needsNewBatsman) {
        nextContext.strikerName = "";
      }
      if (next.currentContext.needsNewBowler) {
        nextContext.bowlerName = "";
      }
      setContext(nextContext);
      setDraft(buildDraft(nextContext));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function undoDelivery() {
    setError(null);
    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/matches/${state.match.id}/undo?editor=${encodeURIComponent(editorToken ?? "")}`,
        { method: "POST" },
      );

      const result = (await response.json()) as MatchState | { error?: string };
      if (!response.ok) {
        setError((result as { error?: string }).error ?? "Unable to undo.");
        return;
      }

      const next = normalizeState(result as MatchState);
      setState(next);
      setContext(hydrateContext(next));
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
        setError((result as { error?: string }).error ?? "Unable to edit this delivery.");
        return;
      }

      setEditDraft(null);
      const next = normalizeState(result as MatchState);
      setState(next);
      setContext(hydrateContext(next));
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
        setError((result as { error?: string }).error ?? "Unable to delete this delivery.");
        return;
      }

      const next = normalizeState(result as MatchState);
      setState(next);
      setContext(hydrateContext(next));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen px-4 py-4 sm:px-6">
      <div className="mx-auto w-full max-w-6xl space-y-4">
        <section className="rounded-3xl border border-white/10 bg-[#122438]/80 p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-amber-200/80">Live Match</p>
              <h1 className="mt-2 text-2xl font-semibold text-white sm:text-3xl">
                {state.match.team_a} vs {state.match.team_b}
              </h1>
              <p className="mt-1 text-sm text-slate-300">Public: {shareUrl.publicUrl}</p>
              <p className="text-sm text-slate-300">Scorer: {shareUrl.scorerUrl}</p>
            </div>
            <div className="flex gap-2">
              <Link href="/matches" className="rounded-full border border-white/15 bg-white/8 px-4 py-2 text-sm">
                History
              </Link>
              <Link href={`/match/${state.match.id}/scoreboard`} className="rounded-full border border-white/15 bg-white/8 px-4 py-2 text-sm">
                Scoreboard
              </Link>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {state.innings.map((inning) => (
              <div key={inning.inningsNumber} className="rounded-2xl border border-white/10 bg-white/6 p-3">
                <p className="text-xs uppercase tracking-[0.15em] text-slate-300">{inning.battingTeam}</p>
                <p className="mt-1 text-2xl font-semibold text-white">
                  {inning.runs}/{inning.wickets}
                </p>
                <p className="text-sm text-slate-300">{inning.oversText} overs</p>
              </div>
            ))}
          </div>

          {state.match.result_summary ? (
            <p className="mt-3 rounded-xl border border-emerald-300/25 bg-emerald-300/10 px-3 py-2 text-sm text-emerald-100">
              {state.match.result_summary}
            </p>
          ) : null}
        </section>

        <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="space-y-4">
            {canEdit ? (
              <div className="rounded-3xl border border-white/10 bg-[#122438]/80 p-4 sm:p-5">
                <p className="text-xs uppercase tracking-[0.22em] text-amber-200/80">Scoring</p>

                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  <input
                    value={context.strikerName}
                    onChange={(event) => setContext((current) => ({ ...current, strikerName: event.target.value }))}
                    placeholder="Striker"
                    className="rounded-xl border border-white/10 bg-[#0a1830] px-3 py-2 text-white"
                  />
                  <input
                    value={context.nonStrikerName}
                    onChange={(event) =>
                      setContext((current) => ({ ...current, nonStrikerName: event.target.value }))
                    }
                    placeholder="Non-striker"
                    className="rounded-xl border border-white/10 bg-[#0a1830] px-3 py-2 text-white"
                  />
                  <input
                    value={context.bowlerName}
                    onChange={(event) => setContext((current) => ({ ...current, bowlerName: event.target.value }))}
                    placeholder="Bowler"
                    className="rounded-xl border border-white/10 bg-[#0a1830] px-3 py-2 text-white"
                  />
                </div>

                {needsNewBatsman ? (
                  <p className="mt-3 rounded-xl border border-amber-300/25 bg-amber-300/10 px-3 py-2 text-sm text-amber-100">
                    Enter next batsman name.
                  </p>
                ) : null}
                {needsNewBowler ? (
                  <p className="mt-2 rounded-xl border border-emerald-300/25 bg-emerald-300/10 px-3 py-2 text-sm text-emerald-100">
                    Enter next bowler.
                  </p>
                ) : null}

                <div className="mt-4 grid grid-cols-4 gap-2">
                  {[0, 1, 2, 3, 4, 6].map((run) => (
                    <button
                      key={run}
                      type="button"
                      onClick={() => setDraft((current) => ({ ...current, runs: run, extraType: null, totalRuns: null }))}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-sm font-semibold",
                        draft.runs === run && draft.extraType === null
                          ? "border-amber-300/35 bg-amber-300/20 text-amber-50"
                          : "border-white/10 bg-white/6 text-white",
                      )}
                    >
                      {run}
                    </button>
                  ))}
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  <select
                    value={draft.extraType ?? "none"}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        extraType:
                          event.target.value === "none" ? null : (event.target.value as Exclude<ExtraType, null>),
                        totalRuns:
                          event.target.value === "wide" || event.target.value === "no_ball"
                            ? current.totalRuns ?? 1
                            : null,
                      }))
                    }
                    className="rounded-xl border border-white/10 bg-[#0a1830] px-3 py-2 text-white"
                  >
                    <option value="none">No extra</option>
                    <option value="wide">Wide</option>
                    <option value="no_ball">No-ball</option>
                    <option value="bye">Bye</option>
                    <option value="leg_bye">Leg bye</option>
                  </select>

                  <select
                    value={draft.isWicket ? "yes" : "no"}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        isWicket: event.target.value === "yes",
                        batsmanOutName:
                          event.target.value === "yes" ? current.batsmanOutName || context.strikerName : null,
                      }))
                    }
                    className="rounded-xl border border-white/10 bg-[#0a1830] px-3 py-2 text-white"
                  >
                    <option value="no">No wicket</option>
                    <option value="yes">Wicket</option>
                  </select>

                  {(draft.extraType === "wide" || draft.extraType === "no_ball") ? (
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={draft.totalRuns ?? ""}
                      onChange={(event) =>
                        setDraft((current) => ({ ...current, totalRuns: Number(event.target.value) || 0 }))
                      }
                      placeholder="Total runs"
                      className="rounded-xl border border-white/10 bg-[#0a1830] px-3 py-2 text-white"
                    />
                  ) : (
                    <div className="rounded-xl border border-transparent px-3 py-2 text-sm text-slate-400">
                      {" "}
                    </div>
                  )}
                </div>

                {(draft.extraType === "wide" || draft.extraType === "no_ball") ? (
                  <p className="mt-2 text-sm text-amber-100">Enter total runs taken on this delivery.</p>
                ) : null}

                {draft.isWicket ? (
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    <select
                      value={draft.dismissalType ?? ""}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          dismissalType: (event.target.value as DismissalType) || null,
                        }))
                      }
                      className="rounded-xl border border-white/10 bg-[#0a1830] px-3 py-2 text-white"
                    >
                      <option value="">Dismissal type</option>
                      {dismissalOptions.map((option) => (
                        <option key={option} value={option}>
                          {option.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                    <input
                      value={draft.batsmanOutName ?? context.strikerName}
                      onChange={(event) =>
                        setDraft((current) => ({ ...current, batsmanOutName: event.target.value || null }))
                      }
                      placeholder="Batsman out"
                      className="rounded-xl border border-white/10 bg-[#0a1830] px-3 py-2 text-white"
                    />
                    {draft.dismissalType === "caught" ? (
                      <input
                        value={draft.fielderName ?? ""}
                        onChange={(event) =>
                          setDraft((current) => ({ ...current, fielderName: event.target.value || null }))
                        }
                        placeholder="Fielder"
                        className="rounded-xl border border-white/10 bg-[#0a1830] px-3 py-2 text-white"
                      />
                    ) : (
                      <div />
                    )}
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!canScore || isSubmitting}
                    onClick={() => void submitDelivery()}
                    className="rounded-full border border-emerald-300/30 bg-emerald-400/15 px-5 py-2 text-sm font-semibold text-emerald-50 disabled:opacity-50"
                  >
                    Record Ball
                  </button>
                  <button
                    type="button"
                    disabled={state.balls.length === 0 || isSubmitting}
                    onClick={() => void undoDelivery()}
                    className="rounded-full border border-white/15 bg-white/8 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    disabled={state.balls.length === 0 || isSubmitting}
                    onClick={() => {
                      const latest = state.balls[0];
                      if (!latest) return;
                      setEditDraft({
                        ballId: latest.id,
                        runs: latest.extra_type ? Math.min(latest.runs_total, 6) : latest.runs_total,
                        totalRuns:
                          latest.extra_type === "wide" || latest.extra_type === "no_ball"
                            ? latest.runs_total
                            : null,
                        isWicket: latest.is_wicket,
                        extraType: latest.extra_type,
                        dismissalType: latest.dismissal_type,
                        batsmanOutName: latest.batsman_out_name,
                        fielderName: latest.fielder_name,
                        strikerName: latest.striker_name,
                        nonStrikerName: latest.non_striker_name,
                        bowlerName: latest.bowler_name,
                        shotZone: latest.shot_zone,
                      });
                    }}
                    className="rounded-full border border-amber-300/25 bg-amber-300/12 px-5 py-2 text-sm font-semibold text-amber-100 disabled:opacity-50"
                  >
                    Edit Last
                  </button>
                </div>

                {editDraft ? (
                  <div className="mt-3 rounded-xl border border-white/10 bg-white/6 p-3">
                    <div className="grid gap-2 sm:grid-cols-3">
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
                        className="rounded-lg border border-white/10 bg-[#0a1830] px-3 py-2 text-white"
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
                        className="rounded-lg border border-white/10 bg-[#0a1830] px-3 py-2 text-white"
                      >
                        <option value="none">None</option>
                        <option value="wide">Wide</option>
                        <option value="no_ball">No-ball</option>
                        <option value="bye">Bye</option>
                        <option value="leg_bye">Leg bye</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void saveEdit()}
                        className="rounded-lg border border-emerald-300/25 bg-emerald-400/15 px-4 py-2 text-sm font-semibold text-emerald-50"
                      >
                        Save Edit
                      </button>
                    </div>
                  </div>
                ) : null}

                {error ? (
                  <p className="mt-3 rounded-xl border border-rose-300/25 bg-rose-400/10 px-3 py-2 text-sm text-rose-100">
                    {error}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="rounded-3xl border border-white/10 bg-[#122438]/80 p-4 text-sm text-slate-200">
                View-only mode. Use scorer link to edit.
              </div>
            )}

            <div className="rounded-3xl border border-white/10 bg-[#122438]/80 p-4 sm:p-5">
              <p className="text-xs uppercase tracking-[0.22em] text-amber-200/80">Scorecard</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-white/6 p-3">
                  <p className="text-sm font-semibold text-white">Batting</p>
                  <div className="mt-2 max-h-44 space-y-1 overflow-y-auto text-sm text-slate-200">
                    {state.battingScorecard.map((row) => (
                      <p key={`${row.inningsNumber}-${row.name}`}>
                        {row.name} {row.runs}({row.balls}) SR {row.strikeRate}
                      </p>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/6 p-3">
                  <p className="text-sm font-semibold text-white">Bowling</p>
                  <div className="mt-2 max-h-44 space-y-1 overflow-y-auto text-sm text-slate-200">
                    {state.bowlingScorecard.map((row) => (
                      <p key={`${row.inningsNumber}-${row.name}`}>
                        {row.name} {row.oversText} {row.wickets}/{row.runs} Eco {row.economy}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-white/10 bg-[#122438]/80 p-4 sm:p-5">
            <p className="text-xs uppercase tracking-[0.22em] text-amber-200/80">Ball by Ball</p>
            <div className="mt-3 space-y-2">
              {state.balls.length ? (
                state.balls.map((ball, index) => (
                  <div
                    key={ball.id}
                    className={cn(
                      "rounded-xl border px-3 py-2",
                      index === 0 ? "border-amber-300/30 bg-amber-300/10" : "border-white/10 bg-white/6",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <p className="font-semibold text-white">
                        {formatBallLabel(ball.over_number, ball.ball_number)} {ballSummary(ball)}
                      </p>
                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() => void deleteBall(ball.id)}
                          className="rounded-full border border-rose-300/25 bg-rose-400/12 px-3 py-1 text-xs text-rose-100"
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      {ball.striker_name} / {ball.non_striker_name} • {ball.bowler_name}
                    </p>
                  </div>
                ))
              ) : (
                <p className="rounded-xl border border-dashed border-white/10 bg-white/4 px-3 py-6 text-center text-sm text-slate-400">
                  No deliveries yet.
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
