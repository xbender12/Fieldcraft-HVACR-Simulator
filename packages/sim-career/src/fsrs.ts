import { FsrsCardState, QuizItem } from '@hvac/schema';

export type FsrsRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

/**
 * Simplified 3-parameter FSRS (Difficulty, Stability, Retrievability)
 * with population default weights per Blueprint Section 9.
 */
export function createNewFsrsCard(nowIso = '2026-12-21T00:00:00.000Z'): FsrsCardState {
  return {
    difficulty: 5.0,
    stabilityDays: 1.0,
    lastReviewedIso: nowIso,
    reps: 0,
    lapses: 0
  };
}

export function fsrsRetrievability(card: FsrsCardState, elapsedDays: number): number {
  const s = Math.max(0.1, card.stabilityDays);
  const t = Math.max(0, elapsedDays);
  // Standard FSRS forgetting curve: R(t) = (1 + t / (9 * S))^(-1)
  return Math.pow(1 + t / (9 * s), -1);
}

export function reviewFsrsCard(
  card: FsrsCardState,
  rating: FsrsRating,
  nowIso = new Date().toISOString()
): FsrsCardState {
  // Difficulty mean reversion around 5.0
  const deltaD = rating === 1 ? 1.1 : rating === 2 ? 0.45 : rating === 3 ? -0.15 : -0.65;
  const newDifficulty = Math.max(1, Math.min(10, 0.9 * (card.difficulty + deltaD) + 0.1 * 5.0));

  let newStability = card.stabilityDays;
  let newLapses = card.lapses;

  if (card.reps === 0) {
    newStability = rating === 1 ? 0.4 : rating === 2 ? 1.2 : rating === 3 ? 2.5 : 5.0;
  } else if (rating === 1) {
    newStability = Math.max(0.3, card.stabilityDays * 0.35);
    newLapses += 1;
  } else {
    const mult = rating === 2 ? 1.25 : rating === 3 ? 2.2 : 3.2;
    const diffFactor = 1.4 - (newDifficulty / 10) * 0.55;
    newStability = Math.min(365, Math.max(0.5, card.stabilityDays * mult * diffFactor));
  }

  return {
    difficulty: Number(newDifficulty.toFixed(2)),
    stabilityDays: Number(newStability.toFixed(2)),
    lastReviewedIso: nowIso,
    reps: card.reps + 1,
    lapses: newLapses
  };
}

/** Picks up to `count` post-job debrief quiz items tied directly to the concepts encountered. */
export function selectPostJobQuizItems(
  quizBank: QuizItem[],
  linkedConceptIds: string[],
  count = 3
): QuizItem[] {
  const conceptSet = new Set(linkedConceptIds);
  const directMatches = quizBank.filter((q) => conceptSet.has(q.conceptId));
  if (linkedConceptIds.length > 0 && directMatches.length >= count) {
    return directMatches.slice(0, count);
  }
  const directIds = new Set(directMatches.map((q) => q.id));
  const preferredTracks = new Set(directMatches.map((q) => q.track));
  const sameTrack = quizBank.filter(
    (q) => !directIds.has(q.id) && preferredTracks.has(q.track)
  );
  const sameTrackIds = new Set(sameTrack.map((q) => q.id));
  const fallback = quizBank.filter((q) => !directIds.has(q.id) && !sameTrackIds.has(q.id));
  return [...directMatches, ...sameTrack, ...fallback].slice(0, count);
}
