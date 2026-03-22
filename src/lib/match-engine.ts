import type {
  BallRow,
  BowlerScorecardRow,
  DismissalType,
  ExtraType,
  MatchAnalytics,
  MatchAwards,
  MatchRow,
  MatchState,
  ScoreBallInput,
} from "@/lib/types";
import { formatOvers } from "@/lib/utils";

type InningsAccumulator = {
  inningsNumber: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  extras: { wides: number; noBalls: number; byes: number; legByes: number };
  completed: boolean;
  currentOverRuns: number;
  overRuns: number[];
};

type BatterAccumulator = {
  name: string;
  inningsNumber: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  dismissalText: string;
};

type BowlerAccumulator = {
  name: string;
  inningsNumber: number;
  legalBalls: number;
  runs: number;
  wickets: number;
  overRunMap: Map<number, number>;
};

type DeriveContext = {
  inningsNumber: number;
  strikerName: string | null;
  nonStrikerName: string | null;
  bowlerName: string | null;
  legalBallsThisInnings: number;
  runsThisInnings: number;
  wicketsThisInnings: number;
  inningsCompleted: boolean;
  matchCompleted: boolean;
  overEndsOnNextLegalBall: boolean;
};

export function isLegalDelivery(extraType: ExtraType) {
  return extraType !== "wide" && extraType !== "no_ball";
}

export function runsOffBatFromInput(input: ScoreBallInput) {
  if (input.extraType === "wide" || input.extraType === "bye" || input.extraType === "leg_bye") {
    return 0;
  }
  if (input.extraType === "no_ball") {
    return Math.max((input.totalRuns ?? 1) - 1, 0);
  }
  return input.runs;
}

export function splitRuns(input: ScoreBallInput) {
  const legal = isLegalDelivery(input.extraType);
  const runsTotal = input.extraType === "wide" || input.extraType === "no_ball" ? input.totalRuns ?? 1 : input.runs;
  const safeRunsTotal = Math.max(0, runsTotal);

  if (input.extraType === "wide") {
    return {
      legal,
      runsTotal: safeRunsTotal,
      runsBat: 0,
      wides: safeRunsTotal,
      noBalls: 0,
      byes: 0,
      legByes: 0,
    };
  }

  if (input.extraType === "no_ball") {
    return {
      legal,
      runsTotal: safeRunsTotal,
      runsBat: Math.max(safeRunsTotal - 1, 0),
      wides: 0,
      noBalls: 1,
      byes: 0,
      legByes: 0,
    };
  }

  if (input.extraType === "bye") {
    return {
      legal,
      runsTotal: safeRunsTotal,
      runsBat: 0,
      wides: 0,
      noBalls: 0,
      byes: safeRunsTotal,
      legByes: 0,
    };
  }

  if (input.extraType === "leg_bye") {
    return {
      legal,
      runsTotal: safeRunsTotal,
      runsBat: 0,
      wides: 0,
      noBalls: 0,
      byes: 0,
      legByes: safeRunsTotal,
    };
  }

  return {
    legal,
    runsTotal: safeRunsTotal,
    runsBat: safeRunsTotal,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
  };
}

export function dismissalLabel(type: DismissalType | null, fielderName: string | null) {
  if (!type) return "out";
  if (type === "caught") {
    return fielderName?.trim() ? `c ${fielderName.trim()}` : "caught";
  }
  if (type === "run_out") return "run out";
  if (type === "lbw") return "lbw";
  if (type === "hit_wicket") return "hit wicket";
  if (type === "retired_out") return "retired out";
  if (type === "obstructing_field") return "obstructing the field";
  if (type === "timed_out") return "timed out";
  return type;
}

export function ballSummary(ball: BallRow) {
  if (ball.is_wicket) {
    return "W";
  }

  if (ball.extra_type === "wide") {
    return ball.runs_total === 1 ? "Wd" : `${ball.runs_total}Wd`;
  }

  if (ball.extra_type === "no_ball") {
    return ball.runs_total === 1 ? "Nb" : `${ball.runs_total}Nb`;
  }

  if (ball.extra_type === "bye") {
    return `${ball.runs_total}B`;
  }

  if (ball.extra_type === "leg_bye") {
    return `${ball.runs_total}Lb`;
  }

  return String(ball.runs_total);
}

function inferCommentary(ball: BallRow) {
  const summary = ballSummary(ball);
  if (ball.is_wicket) {
    const who = ball.batsman_out_name ?? ball.striker_name;
    const dismissal = dismissalLabel(ball.dismissal_type, ball.fielder_name);
    return `${formatOvers(ball.over_number, ball.ball_number)} ${summary} ${who} ${dismissal}.`;
  }

  if (ball.extra_type === "wide" || ball.extra_type === "no_ball") {
    return `${formatOvers(ball.over_number, ball.ball_number)} ${summary} by ${ball.bowler_name}.`;
  }

  return `${formatOvers(ball.over_number, ball.ball_number)} ${summary} to ${ball.striker_name}.`;
}

export function deriveCurrentContext(match: MatchRow, balls: BallRow[]): DeriveContext {
  const innings1LimitBalls = match.overs_limit * match.balls_per_over;
  let inningsNumber = 1;
  let strikerName = match.current_striker_name;
  let nonStrikerName = match.current_non_striker_name;
  let bowlerName = match.current_bowler_name;
  let legalBallsThisInnings = 0;
  let runsThisInnings = 0;
  let wicketsThisInnings = 0;
  let inningsCompleted = false;
  let matchCompleted = false;

  const ordered = [...balls].sort((a, b) => a.event_index - b.event_index);
  for (const ball of ordered) {
    if (ball.innings_number !== inningsNumber) {
      inningsNumber = ball.innings_number;
      legalBallsThisInnings = 0;
      runsThisInnings = 0;
      wicketsThisInnings = 0;
    }

    runsThisInnings += ball.runs_total;
    if (ball.is_wicket) wicketsThisInnings += 1;
    if (isLegalDelivery(ball.extra_type)) legalBallsThisInnings += 1;

    strikerName = ball.striker_name;
    nonStrikerName = ball.non_striker_name;
    bowlerName = ball.bowler_name;

    if (ball.is_wicket) {
      const outName = (ball.batsman_out_name ?? ball.striker_name).trim().toLowerCase();
      if (strikerName && strikerName.trim().toLowerCase() === outName) {
        strikerName = null;
      } else if (nonStrikerName && nonStrikerName.trim().toLowerCase() === outName) {
        nonStrikerName = null;
      }
    }

    if (ball.runs_total % 2 === 1 && !ball.is_wicket) {
      const current = strikerName;
      strikerName = nonStrikerName;
      nonStrikerName = current;
    }

    if (isLegalDelivery(ball.extra_type) && legalBallsThisInnings % match.balls_per_over === 0) {
      const current = strikerName;
      strikerName = nonStrikerName;
      nonStrikerName = current;
      bowlerName = null;
    }

    const inningsDone =
      legalBallsThisInnings >= innings1LimitBalls || wicketsThisInnings >= match.wickets_per_innings;

    if (inningsDone) {
      if (inningsNumber === 1) {
        inningsNumber = 2;
        legalBallsThisInnings = 0;
        runsThisInnings = 0;
        wicketsThisInnings = 0;
        strikerName = null;
        nonStrikerName = null;
        bowlerName = null;
      } else {
        inningsCompleted = true;
        matchCompleted = true;
      }
    }

    if (inningsNumber === 2 && match.team_a_runs > 0 && runsThisInnings > match.team_a_runs) {
      inningsCompleted = true;
      matchCompleted = true;
    }
  }

  const overEndsOnNextLegalBall = (legalBallsThisInnings + 1) % match.balls_per_over === 0;

  return {
    inningsNumber,
    strikerName,
    nonStrikerName,
    bowlerName,
    legalBallsThisInnings,
    runsThisInnings,
    wicketsThisInnings,
    inningsCompleted,
    matchCompleted,
    overEndsOnNextLegalBall,
  };
}

export function deriveMatchState(match: MatchRow, ballsRaw: BallRow[]): MatchState {
  const balls = [...ballsRaw].sort((a, b) => b.event_index - a.event_index);
  const chronological = [...balls].reverse();

  const inningsMap = new Map<number, InningsAccumulator>();
  const battingMap = new Map<string, BatterAccumulator>();
  const bowlingMap = new Map<string, BowlerAccumulator>();
  const fallOfWickets: MatchState["fallOfWickets"] = [];
  const commentary: string[] = [];
  const analytics: MatchAnalytics = {
    worm: [],
    manhattan: [],
    runRateTrend: [],
    wagonWheel: [],
  };
  const wagonMap = new Map<string, { runs: number; balls: number }>();

  for (const ball of chronological) {
    const battingTeam = ball.innings_number === 1 ? match.team_a : match.team_b;
    const bowlingTeam = ball.innings_number === 1 ? match.team_b : match.team_a;
    const inningsKey = ball.innings_number;

    if (!inningsMap.has(inningsKey)) {
      inningsMap.set(inningsKey, {
        inningsNumber: inningsKey,
        battingTeam,
        bowlingTeam,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
        completed: false,
        currentOverRuns: 0,
        overRuns: [],
      });
    }

    const innings = inningsMap.get(inningsKey)!;
    innings.runs += ball.runs_total;
    innings.extras.wides += ball.wides;
    innings.extras.noBalls += ball.no_balls;
    innings.extras.byes += ball.byes;
    innings.extras.legByes += ball.leg_byes;
    innings.currentOverRuns += ball.runs_total;

    if (isLegalDelivery(ball.extra_type)) {
      innings.legalBalls += 1;
      if (ball.ball_number === match.balls_per_over) {
        innings.overRuns.push(innings.currentOverRuns);
        innings.currentOverRuns = 0;
      }
    }

    if (ball.is_wicket) {
      innings.wickets += 1;
      fallOfWickets.push({
        inningsNumber: inningsKey,
        score: innings.runs,
        wicket: innings.wickets,
        batter: ball.batsman_out_name ?? ball.striker_name,
      });
    }

    const batKey = `${inningsKey}:${ball.striker_name.toLowerCase()}`;
    if (!battingMap.has(batKey)) {
      battingMap.set(batKey, {
        name: ball.striker_name,
        inningsNumber: inningsKey,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        dismissalText: "not out",
      });
    }

    const bat = battingMap.get(batKey)!;
    bat.runs += ball.runs_bat;
    if (ball.runs_bat === 4) bat.fours += 1;
    if (ball.runs_bat === 6) bat.sixes += 1;
    if (ball.extra_type !== "wide") bat.balls += 1;

    if (ball.is_wicket) {
      const outName = (ball.batsman_out_name ?? ball.striker_name).trim().toLowerCase();
      const strikerKey = `${inningsKey}:${ball.striker_name.trim().toLowerCase()}`;
      const nonStrikerKey = `${inningsKey}:${ball.non_striker_name.trim().toLowerCase()}`;
      if (outName === ball.striker_name.trim().toLowerCase() && battingMap.has(strikerKey)) {
        const outBat = battingMap.get(strikerKey)!;
        outBat.out = true;
        outBat.dismissalText = dismissalLabel(ball.dismissal_type, ball.fielder_name);
      }
      if (outName === ball.non_striker_name.trim().toLowerCase() && battingMap.has(nonStrikerKey)) {
        const outBat = battingMap.get(nonStrikerKey)!;
        outBat.out = true;
        outBat.dismissalText = dismissalLabel(ball.dismissal_type, ball.fielder_name);
      }
    }

    const bowlKey = `${inningsKey}:${ball.bowler_name.toLowerCase()}`;
    if (!bowlingMap.has(bowlKey)) {
      bowlingMap.set(bowlKey, {
        name: ball.bowler_name,
        inningsNumber: inningsKey,
        legalBalls: 0,
        runs: 0,
        wickets: 0,
        overRunMap: new Map<number, number>(),
      });
    }

    const bowl = bowlingMap.get(bowlKey)!;
    bowl.runs += ball.runs_total;
    if (isLegalDelivery(ball.extra_type)) {
      bowl.legalBalls += 1;
      const overRuns = bowl.overRunMap.get(ball.over_number) ?? 0;
      bowl.overRunMap.set(ball.over_number, overRuns + ball.runs_total);
    }
    if (ball.is_wicket) bowl.wickets += 1;

    const wormRuns =
      (analytics.worm.filter((point) => point.inningsNumber === inningsKey).at(-1)?.runs ?? 0) +
      ball.runs_total;
    analytics.worm.push({ ball: ball.event_index, runs: wormRuns, inningsNumber: inningsKey });

    const zone = ball.shot_zone?.trim() || "Unknown";
    if (!wagonMap.has(zone)) {
      wagonMap.set(zone, { runs: 0, balls: 0 });
    }
    const zoneData = wagonMap.get(zone)!;
    zoneData.runs += ball.runs_total;
    zoneData.balls += 1;

    if (ball.commentary?.trim()) {
      commentary.unshift(ball.commentary);
    } else {
      commentary.unshift(inferCommentary(ball));
    }
  }

  for (const [inningsNumber, innings] of inningsMap.entries()) {
    const overRuns = [...innings.overRuns];
    if (innings.currentOverRuns > 0) {
      overRuns.push(innings.currentOverRuns);
    }
    for (let i = 0; i < overRuns.length; i += 1) {
      const over = i + 1;
      const runs = overRuns[i] ?? 0;
      analytics.manhattan.push({ over, runs, inningsNumber });
      const legalBalls = Math.min(innings.legalBalls, over * match.balls_per_over);
      const runRate = legalBalls ? (innings.runs / legalBalls) * match.balls_per_over : 0;
      analytics.runRateTrend.push({ over, runRate: Number(runRate.toFixed(2)), inningsNumber });
    }
  }

  for (const [zone, value] of wagonMap.entries()) {
    analytics.wagonWheel.push({ zone, runs: value.runs, balls: value.balls });
  }

  const innings = [...inningsMap.values()].sort((a, b) => a.inningsNumber - b.inningsNumber);
  const firstInnings = innings.find((item) => item.inningsNumber === 1);

  const inningsSummary = innings.map((item) => {
    const target = item.inningsNumber === 2 && firstInnings ? firstInnings.runs + 1 : null;
    const ballsRemaining = match.overs_limit * match.balls_per_over - item.legalBalls;
    const runsNeeded = target ? target - item.runs : 0;

    return {
      inningsNumber: item.inningsNumber,
      battingTeam: item.battingTeam,
      bowlingTeam: item.bowlingTeam,
      runs: item.runs,
      wickets: item.wickets,
      legalBalls: item.legalBalls,
      oversText: formatOvers(
        Math.floor(item.legalBalls / match.balls_per_over),
        item.legalBalls % match.balls_per_over,
      ),
      runRate: item.legalBalls ? Number(((item.runs / item.legalBalls) * match.balls_per_over).toFixed(2)) : 0,
      target,
      requiredRate:
        target && runsNeeded > 0 && ballsRemaining > 0
          ? Number(((runsNeeded / ballsRemaining) * match.balls_per_over).toFixed(2))
          : null,
      isCompleted:
        item.legalBalls >= match.overs_limit * match.balls_per_over || item.wickets >= match.wickets_per_innings,
      extras: {
        ...item.extras,
        total: item.extras.wides + item.extras.noBalls + item.extras.byes + item.extras.legByes,
      },
    };
  });

  const battingScorecard = [...battingMap.values()]
    .sort((a, b) => a.inningsNumber - b.inningsNumber || a.name.localeCompare(b.name))
    .map((item) => ({
      name: item.name,
      inningsNumber: item.inningsNumber,
      runs: item.runs,
      balls: item.balls,
      fours: item.fours,
      sixes: item.sixes,
      strikeRate: item.balls ? Number(((item.runs / item.balls) * 100).toFixed(2)) : 0,
      out: item.out,
      dismissalText: item.dismissalText,
    }));

  const bowlingScorecard: BowlerScorecardRow[] = [...bowlingMap.values()]
    .sort((a, b) => a.inningsNumber - b.inningsNumber || a.name.localeCompare(b.name))
    .map((item) => {
      let maidens = 0;
      for (const overRuns of item.overRunMap.values()) {
        if (overRuns === 0) maidens += 1;
      }

      return {
        name: item.name,
        inningsNumber: item.inningsNumber,
        legalBalls: item.legalBalls,
        oversText: formatOvers(
          Math.floor(item.legalBalls / match.balls_per_over),
          item.legalBalls % match.balls_per_over,
        ),
        maidens,
        runs: item.runs,
        wickets: item.wickets,
        economy:
          item.legalBalls > 0
            ? Number(((item.runs / item.legalBalls) * match.balls_per_over).toFixed(2))
            : 0,
      };
    });

  const awards = deriveAwards(battingScorecard, bowlingScorecard);
  const context = deriveCurrentContext(match, chronological);

  return {
    match,
    balls,
    innings: inningsSummary,
    battingScorecard,
    bowlingScorecard,
    fallOfWickets,
    commentary,
    analytics,
    awards,
    currentContext: {
      inningsNumber: context.inningsNumber,
      strikerName: context.strikerName,
      nonStrikerName: context.nonStrikerName,
      bowlerName: context.bowlerName,
      needsNewBatsman: !context.strikerName,
      needsNewBowler: !context.bowlerName,
      inningsCompleted: context.inningsCompleted,
      matchCompleted: context.matchCompleted,
      overEndsOnNextLegalBall: context.overEndsOnNextLegalBall,
    },
  };
}

function deriveAwards(
  batting: MatchState["battingScorecard"],
  bowling: MatchState["bowlingScorecard"],
): MatchAwards {
  const battingSorted = [...batting].sort((a, b) => b.runs - a.runs || a.balls - b.balls);
  const bowlingSorted = [...bowling].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);

  const perfMap = new Map<string, number>();
  for (const batter of batting) {
    const score = batter.runs + batter.fours * 2 + batter.sixes * 3;
    perfMap.set(batter.name, (perfMap.get(batter.name) ?? 0) + score);
  }
  for (const bowler of bowling) {
    const score = bowler.wickets * 25 - bowler.runs * 0.3;
    perfMap.set(bowler.name, (perfMap.get(bowler.name) ?? 0) + score);
  }

  let mvp: string | null = null;
  let mvpScore = -Infinity;
  for (const [name, score] of perfMap.entries()) {
    if (score > mvpScore) {
      mvp = name;
      mvpScore = score;
    }
  }

  return {
    playerOfMatch: mvp,
    bestBatsman: battingSorted[0]?.name ?? null,
    bestBowler: bowlingSorted[0]?.name ?? null,
    mvp,
  };
}
