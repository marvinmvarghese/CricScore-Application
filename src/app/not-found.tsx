import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-6">
      <div className="w-full max-w-xl rounded-[2rem] border border-white/10 bg-white/8 p-8 text-center shadow-[0_30px_90px_rgba(0,0,0,0.24)] backdrop-blur">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-200/80">
          Match not found
        </p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white">
          This scorecard doesn&apos;t exist.
        </h1>
        <p className="mt-4 text-base leading-7 text-slate-300">
          The public match URL may be wrong, or the match hasn&apos;t been created in
          Supabase yet.
        </p>
        <Link
          href="/start"
          className="mt-8 inline-flex rounded-full bg-amber-400 px-6 py-3 text-base font-semibold text-slate-950 transition hover:bg-amber-300"
        >
          Start a Match
        </Link>
      </div>
    </main>
  );
}
