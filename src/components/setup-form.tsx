"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { matchFormSchema } from "@/lib/scoring";

export function SetupForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(formData: FormData) {
    setError(null);

    const payload = matchFormSchema.safeParse({
      title: formData.get("title"),
      teamA: formData.get("teamA"),
      teamB: formData.get("teamB"),
      tournamentName: formData.get("tournamentName"),
      scheduledAt: formData.get("scheduledAt"),
      oversLimit: formData.get("oversLimit"),
      ballsPerOver: formData.get("ballsPerOver"),
      wicketsPerInnings: formData.get("wicketsPerInnings"),
    });

    if (!payload.success) {
      setError(payload.error.issues[0]?.message ?? "Please check your match details.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/matches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload.data),
      });

      const result = (await response.json()) as {
        matchId?: string;
        creatorToken?: string;
        scorerToken?: string;
        editorUrl?: string;
        scorerUrl?: string;
        publicUrl?: string;
        error?: string;
      };

      if (!response.ok || !result.matchId || !result.creatorToken) {
        setError(result.error ?? "Unable to create match right now.");
        return;
      }

      router.push(`/match/${result.matchId}?editor=${result.creatorToken}`);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form action={submit} className="space-y-5">
      <div className="space-y-2">
        <label htmlFor="title" className="text-sm font-medium text-slate-200">
          Match title (optional)
        </label>
        <input
          id="title"
          name="title"
          placeholder="Weekend League Match 7"
          className="w-full rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-base text-white outline-none ring-0 transition placeholder:text-slate-400 focus:border-amber-300/60 focus:bg-white/8"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="teamA" className="text-sm font-medium text-slate-200">
          Team A
        </label>
        <input
          id="teamA"
          name="teamA"
          placeholder="Mumbai Meteors"
          className="w-full rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-base text-white outline-none ring-0 transition placeholder:text-slate-400 focus:border-amber-300/60 focus:bg-white/8"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="teamB" className="text-sm font-medium text-slate-200">
          Team B
        </label>
        <input
          id="teamB"
          name="teamB"
          placeholder="Delhi Strikers"
          className="w-full rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-base text-white outline-none ring-0 transition placeholder:text-slate-400 focus:border-amber-300/60 focus:bg-white/8"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="tournamentName" className="text-sm font-medium text-slate-200">
          Tournament (optional)
        </label>
        <input
          id="tournamentName"
          name="tournamentName"
          placeholder="City T20 Cup"
          className="w-full rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-base text-white outline-none ring-0 transition placeholder:text-slate-400 focus:border-amber-300/60 focus:bg-white/8"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="scheduledAt" className="text-sm font-medium text-slate-200">
          Scheduled start (optional)
        </label>
        <input
          id="scheduledAt"
          name="scheduledAt"
          type="datetime-local"
          className="w-full rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-base text-white outline-none ring-0 transition placeholder:text-slate-400 focus:border-amber-300/60 focus:bg-white/8"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="oversLimit" className="text-sm font-medium text-slate-200">
          Overs limit
        </label>
        <input
          id="oversLimit"
          name="oversLimit"
          type="number"
          min={1}
          max={50}
          defaultValue={20}
          className="w-full rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-base text-white outline-none ring-0 transition placeholder:text-slate-400 focus:border-amber-300/60 focus:bg-white/8"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="ballsPerOver" className="text-sm font-medium text-slate-200">
          Balls per over
        </label>
        <input
          id="ballsPerOver"
          name="ballsPerOver"
          type="number"
          min={4}
          max={12}
          defaultValue={6}
          className="w-full rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-base text-white outline-none ring-0 transition placeholder:text-slate-400 focus:border-amber-300/60 focus:bg-white/8"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="wicketsPerInnings" className="text-sm font-medium text-slate-200">
          Wickets per innings
        </label>
        <input
          id="wicketsPerInnings"
          name="wicketsPerInnings"
          type="number"
          min={1}
          max={11}
          defaultValue={10}
          className="w-full rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-base text-white outline-none ring-0 transition placeholder:text-slate-400 focus:border-amber-300/60 focus:bg-white/8"
        />
      </div>

      {error ? (
        <p className="rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={isSubmitting}
        className="flex w-full items-center justify-center rounded-full bg-amber-400 px-5 py-3 text-base font-semibold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Creating match..." : "Create Public Match"}
      </button>
    </form>
  );
}
