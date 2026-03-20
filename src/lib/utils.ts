export function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function formatOvers(over: number, ball: number) {
  return `${over}.${ball}`;
}

export function createMatchId() {
  return crypto.randomUUID().slice(0, 8);
}

export function formatBallLabel(overNumber: number, ballNumber: number) {
  return `${overNumber}.${ballNumber}`;
}
