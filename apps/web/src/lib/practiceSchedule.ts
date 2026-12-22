/** Choices offered for the practice schedule (ADR-005). The server applies them to the weekly plan. */
export const PRACTICE_DAYS = [3, 5, 7] as const;
export const PRACTICE_MINUTES = [5, 10, 15] as const;

export type PracticeDays = (typeof PRACTICE_DAYS)[number];
export type PracticeMinutes = (typeof PRACTICE_MINUTES)[number];
