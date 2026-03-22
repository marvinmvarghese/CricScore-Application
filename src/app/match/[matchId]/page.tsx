import { MatchShell } from "@/components/match-shell";
import { fetchMatchState } from "@/lib/supabase/queries";

type MatchPageProps = {
  params: Promise<{
    matchId: string;
  }>;
  searchParams: Promise<{
    editor?: string;
  }>;
};

export default async function MatchPage({ params, searchParams }: MatchPageProps) {
  const { matchId } = await params;
  const { editor } = await searchParams;
  const initialState = await fetchMatchState(matchId);
  const canEdit =
    !!editor &&
    (editor === initialState.match.creator_token || editor === initialState.match.scorer_token);

  return <MatchShell initialState={initialState} canEdit={canEdit} editorToken={editor ?? null} />;
}
