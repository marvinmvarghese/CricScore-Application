import Link from "next/link";
import { SetupForm } from "@/components/setup-form";

export default function StartPage() {
  return (
    <main className="min-h-screen px-4 py-5 sm:px-6">
      <div className="mx-auto flex min-h-[calc(100vh-2.5rem)] w-full max-w-5xl flex-col rounded-[2rem] border border-white/10 bg-white/8 p-5 shadow-[0_30px_90px_rgba(0,0,0,0.26)] backdrop-blur sm:p-6 lg:grid lg:grid-cols-[0.9fr_1.1fr] lg:gap-6">
        <section className="flex flex-col justify-between rounded-[1.6rem] bg-[linear-gradient(180deg,#122638_0%,#0d1d2f_100%)] p-5 sm:p-6">
          <div>
            <Link
              href="/"
              className="text-xs font-semibold uppercase tracking-[0.26em] text-amber-200/80"
            >
              Back Home
            </Link>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
              Start a public cricket match in one step.
            </h1>
            <p className="mt-4 max-w-md text-base leading-7 text-slate-300">
              Enter both teams, pick the overs limit, and we’ll generate a live
              match URL you can share instantly.
            </p>
          </div>

          <div className="mt-8 grid gap-3 text-sm text-slate-300 sm:grid-cols-3 lg:grid-cols-1">
            <div className="rounded-2xl border border-white/8 bg-white/6 p-4">
              No sign-in or onboarding
            </div>
            <div className="rounded-2xl border border-white/8 bg-white/6 p-4">
              Live score sync for every viewer
            </div>
            <div className="rounded-2xl border border-white/8 bg-white/6 p-4">
              Ball-by-ball event capture
            </div>
          </div>
        </section>

        <section className="mt-5 rounded-[1.6rem] border border-white/8 bg-slate-950/55 p-5 lg:mt-0 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.26em] text-emerald-200/80">
            Match Setup
          </p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-white">
            Create match
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Anyone with the URL can view live updates immediately.
          </p>

          <div className="mt-6">
            <SetupForm />
          </div>
        </section>
      </div>
    </main>
  );
}
