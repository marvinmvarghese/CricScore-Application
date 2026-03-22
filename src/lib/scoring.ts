import { z } from "zod";
import type { BallRow, ExtraType, ScoreBallInput } from "@/lib/types";
import { ballSummary } from "@/lib/match-engine";

export const matchFormSchema = z
  .object({
    title: z.string().trim().max(80).optional().or(z.literal("")),
    teamA: z.string().trim().min(1).max(40),
    teamB: z.string().trim().min(1).max(40),
    tournamentName: z.string().trim().max(60).optional().or(z.literal("")),
    scheduledAt: z.string().trim().max(40).optional().or(z.literal("")),
    oversLimit: z.coerce.number().int().min(1).max(50),
    ballsPerOver: z.coerce.number().int().min(4).max(12),
    wicketsPerInnings: z.coerce.number().int().min(1).max(11),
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
    totalRuns: z.number().int().min(0).max(12).nullable(),
    isWicket: z.boolean(),
    extraType: z.enum(["wide", "no_ball", "bye", "leg_bye"]).nullable(),
    dismissalType: z
      .enum([
        "bowled",
        "caught",
        "lbw",
        "run_out",
        "stumped",
        "hit_wicket",
        "retired_out",
        "obstructing_field",
        "timed_out",
      ])
      .nullable(),
    batsmanOutName: playerNameSchema.nullable(),
    fielderName: playerNameSchema.nullable(),
    strikerName: playerNameSchema,
    nonStrikerName: playerNameSchema,
    bowlerName: playerNameSchema,
    shotZone: z.string().trim().max(30).nullable(),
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

    if ((value.extraType === "wide" || value.extraType === "no_ball") && value.totalRuns === null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Enter total runs taken on this delivery.",
        path: ["totalRuns"],
      });
    }

    if (value.totalRuns !== null && value.extraType === null && value.totalRuns !== value.runs) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Total runs can be set only for wides/no-balls.",
        path: ["totalRuns"],
      });
    }

    if (value.isWicket && value.dismissalType === null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Select dismissal type.",
        path: ["dismissalType"],
      });
    }

    if (value.isWicket && !value.batsmanOutName?.trim()) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Select batsman out.",
        path: ["batsmanOutName"],
      });
    }

    if (value.isWicket && value.dismissalType === "caught" && !value.fielderName?.trim()) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Fielder name is required for caught dismissals.",
        path: ["fielderName"],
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
  payload: Pick<ScoreBallInput, "runs" | "extraType">;
  tone: "neutral" | "accent" | "warning";
}> = [
  { label: "0", payload: { runs: 0, extraType: null }, tone: "neutral" },
  { label: "1", payload: { runs: 1, extraType: null }, tone: "neutral" },
  { label: "2", payload: { runs: 2, extraType: null }, tone: "neutral" },
  { label: "3", payload: { runs: 3, extraType: null }, tone: "neutral" },
  { label: "4", payload: { runs: 4, extraType: null }, tone: "accent" },
  { label: "6", payload: { runs: 6, extraType: null }, tone: "accent" },
  { label: "Wide", payload: { runs: 0, extraType: "wide" }, tone: "warning" },
  { label: "No-Ball", payload: { runs: 0, extraType: "no_ball" }, tone: "warning" },
  { label: "Bye", payload: { runs: 1, extraType: "bye" }, tone: "warning" },
  { label: "Leg Bye", payload: { runs: 1, extraType: "leg_bye" }, tone: "warning" },
];

export function isLegalDelivery(extraType: ExtraType) {
  return extraType === null;
}

export function runsOffBat(ball: BallRow) {
  return ball.runs_bat;
}

export function getEventSummary(ball: BallRow) {
  return ballSummary(ball);
}
