import { z } from "zod";
import type { BallRow, ExtraType, ScoreBallInput } from "@/lib/types";

export const matchFormSchema = z
  .object({
    teamA: z.string().trim().min(1).max(40),
    teamB: z.string().trim().min(1).max(40),
    oversLimit: z.coerce.number().int().min(1).max(50),
  })
  .superRefine((value, context) => {
    if (value.teamA.toLowerCase() === value.teamB.toLowerCase()) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Team names must be different.",
        path: ["teamB"],
      });
    }
  });

const playerNameSchema = z.string().trim().min(1).max(40);

const scoringBaseSchema = z
  .object({
    runs: z.number().int().min(0).max(6),
    isWicket: z.boolean(),
    extraType: z.enum(["wide", "no_ball"]).nullable(),
    strikerName: playerNameSchema,
    nonStrikerName: playerNameSchema,
    bowlerName: playerNameSchema,
  })
  .superRefine((value, context) => {
    if (![0, 1, 2, 3, 4, 6].includes(value.runs)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Runs must be one of 0, 1, 2, 3, 4, or 6.",
        path: ["runs"],
      });
    }

    if (value.strikerName.toLowerCase() === value.nonStrikerName.toLowerCase()) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Striker and non-striker must be different players.",
        path: ["nonStrikerName"],
      });
    }
  });

export const scoreBallSchema = scoringBaseSchema;

export const editBallSchema = scoringBaseSchema.extend({
  ballId: z.string().uuid(),
});

export const deleteBallSchema = z.object({
  ballId: z.string().uuid(),
});

export const manualPlayerContextSchema = z
  .object({
    strikerName: playerNameSchema,
    nonStrikerName: playerNameSchema,
    bowlerName: playerNameSchema,
  })
  .superRefine((value, context) => {
    if (value.strikerName.toLowerCase() === value.nonStrikerName.toLowerCase()) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Striker and non-striker must be different players.",
        path: ["nonStrikerName"],
      });
    }
  });

export const scoringButtons: Array<{
  label: string;
  payload: Pick<ScoreBallInput, "runs" | "isWicket" | "extraType">;
  tone: "neutral" | "accent" | "warning";
}> = [
  { label: "0", payload: { runs: 0, isWicket: false, extraType: null }, tone: "neutral" },
  { label: "1", payload: { runs: 1, isWicket: false, extraType: null }, tone: "neutral" },
  { label: "2", payload: { runs: 2, isWicket: false, extraType: null }, tone: "neutral" },
  { label: "3", payload: { runs: 3, isWicket: false, extraType: null }, tone: "neutral" },
  { label: "4", payload: { runs: 4, isWicket: false, extraType: null }, tone: "accent" },
  { label: "6", payload: { runs: 6, isWicket: false, extraType: null }, tone: "accent" },
  { label: "Wide", payload: { runs: 0, isWicket: false, extraType: "wide" }, tone: "warning" },
  {
    label: "No-Ball",
    payload: { runs: 0, isWicket: false, extraType: "no_ball" },
    tone: "warning",
  },
  { label: "Wicket", payload: { runs: 0, isWicket: true, extraType: null }, tone: "warning" },
];

export function isLegalDelivery(extraType: ExtraType) {
  return extraType === null;
}

export function runsOffBat(ball: BallRow) {
  if (ball.extra_type === "wide") {
    return 0;
  }

  if (ball.extra_type === "no_ball") {
    return Math.max(ball.runs - 1, 0);
  }

  return ball.runs;
}

export function getEventSummary(ball: BallRow) {
  const offBat = runsOffBat(ball);

  if (ball.extra_type === "wide") {
    return ball.runs > 1 ? `Wd+${ball.runs - 1}` : "Wd";
  }

  if (ball.extra_type === "no_ball") {
    return ball.runs > 1 ? `Nb+${offBat}` : "Nb";
  }

  if (ball.is_wicket && ball.runs === 0) {
    return "W";
  }

  if (ball.is_wicket) {
    return `${ball.runs}W`;
  }

  return String(ball.runs);
}
