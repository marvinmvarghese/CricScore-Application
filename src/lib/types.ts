export type ExtraType = "wide" | "no_ball" | "bye" | "leg_bye" | null;
export type MatchStatus = "live" | "innings_break" | "completed";
export type DismissalType =
  | "bowled"
  | "caught"
  | "lbw"
  | "run_out"
  | "stumped"
  | "hit_wicket"
  | "retired_out"
  | "obstructing_field"
  | "timed_out";

export type MatchRow = {
  id: string;
  title: string | null;
  team_a: string;
  team_b: string;
  tournament_name: string | null;
  scheduled_at: string | null;
  overs_limit: number;
  balls_per_over: number;
  wickets_per_innings: number;
  current_innings: number;
  total_runs: number;
  wickets: number;
  current_over: number;
  current_ball: number;
  current_striker_name: string | null;
  current_non_striker_name: string | null;
  current_bowler_name: string | null;
  creator_token: string;
  scorer_token: string;
  status: MatchStatus;
  result_summary: string | null;
  team_a_runs: number;
  team_a_wickets: number;
  team_a_balls: number;
  team_b_runs: number;
  team_b_wickets: number;
  team_b_balls: number;
  created_at: string;
  updated_at: string;
};

export type BallRow = {
  id: string;
  match_id: string;
  event_index: number;
  innings_number: number;
  over_number: number;
  ball_number: number;
  runs_total: number;
  runs_bat: number;
  wides: number;
  no_balls: number;
  byes: number;
  leg_byes: number;
  is_wicket: boolean;
  dismissal_type: DismissalType | null;
  batsman_out_name: string | null;
  fielder_name: string | null;
  extra_type: ExtraType;
  striker_name: string;
  non_striker_name: string;
  bowler_name: string;
  shot_zone: string | null;
  commentary: string | null;
  created_at: string;
};

export type MatchFormInput = {
  teamA: string;
  teamB: string;
  title?: string;
  tournamentName?: string;
  scheduledAt?: string | null;
  oversLimit: number;
  ballsPerOver: number;
  wicketsPerInnings: number;
};

export type ScoreBallInput = {
  runs: number;
  extraType: ExtraType;
  totalRuns: number | null;
  isWicket: boolean;
  dismissalType: DismissalType | null;
  batsmanOutName: string | null;
  fielderName: string | null;
  strikerName: string;
  nonStrikerName: string;
  bowlerName: string;
  shotZone: string | null;
};

export type EditBallInput = ScoreBallInput & {
  ballId: string;
};

export type DeleteBallInput = {
  ballId: string;
};

export type InningsSummary = {
  inningsNumber: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  oversText: string;
  runRate: number;
  target: number | null;
  requiredRate: number | null;
  isCompleted: boolean;
  extras: {
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
    total: number;
  };
};

export type BatterScorecardRow = {
  name: string;
  inningsNumber: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  out: boolean;
  dismissalText: string;
};

export type BowlerScorecardRow = {
  name: string;
  inningsNumber: number;
  legalBalls: number;
  oversText: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
};

export type MatchAnalytics = {
  worm: Array<{ ball: number; runs: number; inningsNumber: number }>;
  manhattan: Array<{ over: number; runs: number; inningsNumber: number }>;
  runRateTrend: Array<{ over: number; runRate: number; inningsNumber: number }>;
  wagonWheel: Array<{ zone: string; runs: number; balls: number }>;
};

export type MatchAwards = {
  playerOfMatch: string | null;
  bestBatsman: string | null;
  bestBowler: string | null;
  mvp: string | null;
};

export type MatchState = {
  match: MatchRow;
  balls: BallRow[];
  innings: InningsSummary[];
  battingScorecard: BatterScorecardRow[];
  bowlingScorecard: BowlerScorecardRow[];
  fallOfWickets: Array<{ inningsNumber: number; score: number; wicket: number; batter: string }>;
  commentary: string[];
  analytics: MatchAnalytics;
  awards: MatchAwards;
  currentContext: {
    inningsNumber: number;
    strikerName: string | null;
    nonStrikerName: string | null;
    bowlerName: string | null;
    needsNewBatsman: boolean;
    needsNewBowler: boolean;
    inningsCompleted: boolean;
    matchCompleted: boolean;
    overEndsOnNextLegalBall: boolean;
  };
};
