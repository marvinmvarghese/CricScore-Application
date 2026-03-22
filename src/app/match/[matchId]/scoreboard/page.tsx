import { MatchShell } from "@/components/match-shell";
import { fetchMatchState } from "@/lib/supabase/queries";

type ScoreboardPageProps = {
  params: Promise<{
    matchId: string;
  }>;
};

export default async function ScoreboardPage({ params }: ScoreboardPageProps) {
  const { matchId } = await params;
  const initialState = await fetchMatchState(matchId);

  return <MatchShell initialState={initialState} canEdit={false} editorToken={null} />;
}
