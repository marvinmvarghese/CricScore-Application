import { MatchShell } from "@/components/match-shell";
import { fetchMatchState } from "@/lib/supabase/queries";

type MatchPageProps = {
  params: Promise<{
    matchId: string;
  }>;
};

export default async function MatchPage({ params }: MatchPageProps) {
  const { matchId } = await params;
  const initialState = await fetchMatchState(matchId);

  return <MatchShell initialState={initialState} />;
}
