import Link from "next/link";

export default function Home() {
  return (
    <main className="relative isolate flex min-h-screen flex-col overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(255,196,80,0.18),_transparent_36%),linear-gradient(180deg,_#081018_0%,_#102136_52%,_#081018_100%)] text-white">
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(120deg,rgba(255,255,255,0.06)_0%,transparent_30%,transparent_70%,rgba(255,255,255,0.03)_100%)]" />
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-6 py-8 sm:px-8 lg:px-10">
        <header className="flex items-center justify-between py-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-amber-200/80">
              CricScore
            </p>
            <p className="mt-2 max-w-xs text-sm text-slate-300">
              Zero-login cricket scoring built for quick matches and instant live
              sharing.
            </p>
          </div>
          <Link
            href="/start"
            className="rounded-full border border-white/15 bg-white/10 px-5 py-2 text-sm font-semibold text-white transition hover:bg-white/15"
          >
            Start Match
          </Link>
        </header>

        <section className="flex flex-1 flex-col justify-center py-12 sm:py-18">
          <div className="grid gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div>
              <p className="inline-flex rounded-full border border-emerald-400/20 bg-emerald-300/10 px-3 py-1 text-xs font-medium uppercase tracking-[0.24em] text-emerald-200">
                Realtime. Public. Instant.
              </p>
              <h1 className="mt-6 max-w-3xl text-5xl font-semibold tracking-tight text-balance text-white sm:text-6xl">
                Start a cricket match in seconds and score it live from any
                phone.
              </h1>
              <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">
                Create a public match URL, tap runs and extras as they happen,
                and let every viewer watch the scoreboard update in real time.
              </p>
              <div className="mt-10 flex flex-col gap-4 sm:flex-row">
                <Link
                  href="/start"
                  className="inline-flex items-center justify-center rounded-full bg-amber-400 px-6 py-3 text-base font-semibold text-slate-950 transition hover:bg-amber-300"
                >
                  Start Match
                </Link>
                <a
                  href="#features"
                  className="inline-flex items-center justify-center rounded-full border border-white/15 bg-white/6 px-6 py-3 text-base font-semibold text-white transition hover:bg-white/12"
                >
                  How It Works
                </a>
              </div>
            </div>

            <div className="rounded-[2rem] border border-white/10 bg-white/8 p-5 shadow-[0_30px_90px_rgba(4,10,18,0.45)] backdrop-blur">
              <div className="rounded-[1.6rem] border border-white/8 bg-slate-950/80 p-5">
                <div className="flex items-center justify-between text-sm text-slate-400">
                  <span>Live match preview</span>
                  <span>00:14 latency</span>
                </div>
                <div className="mt-5 rounded-[1.4rem] bg-[linear-gradient(180deg,#18314b_0%,#102136_100%)] p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm uppercase tracking-[0.2em] text-slate-300">
                        Royals vs Titans
                      </p>
                      <p className="mt-3 text-5xl font-semibold tracking-tight">
                        126/4
                      </p>
                      <p className="mt-2 text-sm text-slate-300">
                        Over 15.2 of 20
                      </p>
                    </div>
                    <div className="rounded-2xl border border-emerald-400/20 bg-emerald-300/10 px-4 py-3 text-right">
                      <p className="text-xs uppercase tracking-[0.18em] text-emerald-200">
                        Live
                      </p>
                      <p className="mt-1 text-lg font-semibold text-white">
                        Synced
                      </p>
                    </div>
                  </div>
                  <div className="mt-5 grid grid-cols-6 gap-2 text-center text-sm font-semibold">
                    {["1", "4", "Wd", "0", "6", "Nb"].map((token) => (
                      <div
                        key={token}
                        className="rounded-2xl border border-white/8 bg-white/8 px-3 py-3 text-slate-100"
                      >
                        {token}
                      </div>
                    ))}
                  </div>
                </div>
                <div
                  id="features"
                  className="mt-5 grid gap-3 text-sm text-slate-300 sm:grid-cols-3"
                >
                  <div className="rounded-2xl border border-white/8 bg-white/6 p-4">
                    Public match URLs
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/6 p-4">
                    Ball-by-ball event log
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/6 p-4">
                    Realtime scoreboard sync
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
