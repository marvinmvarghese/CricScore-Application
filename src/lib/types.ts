export type ExtraType = "wide" | "no_ball" | null;

export type MatchStatus = "live" | "completed";

export type MatchRow = {
  id: string;
  team_a: string;
  team_b: string;
  overs_limit: number;
  total_runs: number;
  wickets: number;
  current_over: number;
  current_ball: number;
  current_striker_name: string | null;
  current_non_striker_name: string | null;
  current_bowler_name: string | null;
  status: MatchStatus;
  result_summary: string | null;
  created_at: string;
  updated_at: string;
};

export type BallRow = {
  id: string;
  match_id: string;
  event_index: number;
  over_number: number;
  ball_number: number;
  runs: number;
  is_wicket: boolean;
  extra_type: ExtraType;
  striker_name: string;
  non_striker_name: string;
  bowler_name: string;
  created_at: string;
};

export type MatchState = {
  match: MatchRow;
  balls: BallRow[];
};

export type MatchFormInput = {
  teamA: string;
  teamB: string;
  oversLimit: number;
};

export type ScoreBallInput = {
  runs: number;
  isWicket: boolean;
  extraType: ExtraType;
  strikerName: string;
  nonStrikerName: string;
  bowlerName: string;
};

export type EditBallInput = {
  ballId: string;
  runs: number;
  isWicket: boolean;
  extraType: ExtraType;
  strikerName: string;
  nonStrikerName: string;
  bowlerName: string;
};

export type DeleteBallInput = {
  ballId: string;
};

export type RpcMatchState = MatchRow;
