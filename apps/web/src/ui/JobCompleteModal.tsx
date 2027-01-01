import { useEffect, useRef, useState } from 'preact/hooks';
import { CareerProfile, InvoiceBreakdown, JobGrade, QuizItem } from '@hvac/schema';
import { getRankProgress } from '@hvac/sim-career';

interface Props {
  invoice: InvoiceBreakdown;
  prevProfile: CareerProfile | null;
  profile: CareerProfile;
  debriefQuestions: QuizItem[];
  nextJobLabel: string;
  onNextJob: () => void;
  onReturnToMenu: () => void;
  onAnswerQuiz: (quizId: string, correct: boolean) => void;
  onQuizAudioCue: (cue: 'quiz_correct' | 'quiz_wrong' | 'reward_tick' | 'cash_register' | 'level_up') => void;
  onXpTick?: (progress01: number) => void;
  onClose: () => void;
}

type RewardsAnimStage = 'entering' | 'rows' | 'cash' | 'xp' | 'done';

const GRADE_LABEL: Record<JobGrade, string> = {
  S: 'MASTERWORK',
  A: 'CLEAN FIX',
  B: 'SOLID CALL',
  C: 'NEEDS WORK'
};

export function JobCompleteModal({
  invoice,
  prevProfile,
  profile,
  debriefQuestions,
  nextJobLabel,
  onNextJob,
  onReturnToMenu,
  onAnswerQuiz,
  onQuizAudioCue,
  onXpTick,
  onClose
}: Props) {
  const [stage, setStage] = useState<'rewards' | 'quiz'>('rewards');
  const [animStage, setAnimStage] = useState<RewardsAnimStage>('entering');
  const [revealedRows, setRevealedRows] = useState(0);
  const [cashLocked, setCashLocked] = useState(false);
  const [rankUpVisible, setRankUpVisible] = useState(false);
  const [displayPayout, setDisplayPayout] = useState(0);

  const startXp = prevProfile?.xp ?? Math.max(0, profile.xp - invoice.xpEarned);
  const startProg = getRankProgress(startXp);
  const endProg = getRankProgress(profile.xp);
  const rankedUp = !invoice.integrityBlocked && endProg.currentRank !== startProg.currentRank;
  const targetXpPct = endProg.progressPct;
  const startXpPctInit = startProg.progressPct;

  const [xpPct, setXpPct] = useState(startXpPctInit);
  const [quizIdx, setQuizIdx] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [results, setResults] = useState<Array<'correct' | 'wrong'>>([]);

  // Track active choreography timers/rAF so Fast-Forward or unmount cancels cleanly
  const animCleanupRef = useRef<() => void>(() => {});
  const audioCueRef = useRef(onQuizAudioCue);
  audioCueRef.current = onQuizAudioCue;
  const xpTickRef = useRef(onXpTick);
  xpTickRef.current = onXpTick;

  const isReturnVisit = Boolean(invoice.isReturnVisitDiagnostic);
  const grade: JobGrade = invoice.grade ?? 'B';
  const gradeMult = invoice.gradeMultiplier ?? 1.0;
  const safetyScore = invoice.safetyCraftScore ?? 100;
  const safetyItems = invoice.safetyCraftItems ?? [];
  const wastedItems = invoice.wastedPartItems ?? [];
  const firstTimeFix = Boolean(invoice.firstTimeFix);
  const firstTimeBonusUsd = invoice.firstTimeFixBonusUsd ?? 0;
  const firstTimeBonusXp = invoice.firstTimeFixBonusXp ?? 0;

  const currentQ = debriefQuestions[quizIdx];
  const answered = selectedChoice !== null;
  const wasCorrect = currentQ ? selectedChoice === currentQ.correctIndex : false;
  const allQuizAnswered =
    debriefQuestions.length > 0 &&
    results.length === debriefQuestions.length &&
    results.every((r) => r === 'correct' || r === 'wrong');
  const correctCount = results.filter((r) => r === 'correct').length;

  const lineItems: Array<{ label: string; value: string; floatTag?: string; cls?: string }> = [];
  if (isReturnVisit) {
    lineItems.push({
      label: 'Diagnostic Trip Fee',
      value: `$${invoice.basePayoutUsd}`,
      floatTag: `+$${invoice.basePayoutUsd}`,
      cls: 'bonus'
    });
    if (invoice.followUpRecord) {
      lineItems.push({
        label: `Remaining Repair Pay (${invoice.followUpRecord.requiredSpecialtyToolName})`,
        value: `$${invoice.followUpRecord.remainingPayoutUsd} later`,
        cls: 'muted'
      });
    }
  } else {
    lineItems.push({
      label: 'Base Tech Pay',
      value: `$${invoice.basePayoutUsd}`,
      floatTag: invoice.basePayoutUsd > 0 ? `+$${invoice.basePayoutUsd}` : undefined
    });
    if (invoice.weatherSurgePct && invoice.weatherSurgePct > 0) {
      lineItems.push({
        label: invoice.weatherSurgeLabel ?? `Weather Surge (+${invoice.weatherSurgePct}%)`,
        value: invoice.weatherSurgeBonusUsd ? `incl. +$${invoice.weatherSurgeBonusUsd}` : `+${invoice.weatherSurgePct}%`,
        cls: 'bonus'
      });
    }
    lineItems.push(
      firstTimeFix
        ? {
            label: 'First-Time Fix Bonus (+25%)',
            value: `+$${firstTimeBonusUsd}`,
            floatTag: firstTimeBonusXp > 0 ? `+${firstTimeBonusXp} XP` : undefined,
            cls: 'bonus'
          }
        : {
            label: 'First-Time Fix Bonus (+25%)',
            value: wastedItems.length > 0 ? 'Forfeited (parts swapped)' : '$0',
            cls: wastedItems.length > 0 ? 'deduct' : 'muted'
          }
    );
    if (invoice.safetyBonusUsd > 0) {
      lineItems.push({
        label: `Safety & Craftsmanship (${safetyScore}/100)`,
        value: `+$${invoice.safetyBonusUsd}`,
        floatTag: `+$${invoice.safetyBonusUsd}`,
        cls: 'bonus'
      });
    } else {
      lineItems.push({
        label: `Safety & Craftsmanship (${safetyScore}/100)`,
        value: '$0',
        cls: 'muted'
      });
    }
    lineItems.push({
      label: `Job Grade Multiplier (${grade})`,
      value: `${gradeMult.toFixed(2)}×`,
      cls: grade === 'S' || grade === 'A' ? 'bonus' : grade === 'C' ? 'deduct' : undefined
    });
    for (const wp of wastedItems) {
      lineItems.push({
        label: `Wasted Part: ${wp.label}`,
        value: `-$${wp.costUsd}`,
        cls: 'deduct'
      });
    }
    const extraFees = invoice.wastedPartsDeductionUsd - wastedItems.reduce((s, w) => s + w.costUsd, 0);
    if (extraFees > 0) {
      lineItems.push({
        label: 'Unreturned / Lost Tool Fee',
        value: `-$${extraFees}`,
        cls: 'deduct'
      });
    }
    if (invoice.loanerFeesUsd > 0) {
      lineItems.push({ label: 'Loaner Tool Fee', value: `-$${invoice.loanerFeesUsd}`, cls: 'deduct' });
    }
    if (invoice.epaFinesUsd > 0) {
      lineItems.push({ label: 'EPA 40 CFR 84 Fine', value: `-$${invoice.epaFinesUsd}`, cls: 'deduct' });
    }
  }

  // Reset stage & quiz state when a new invoice arrives
  useEffect(() => {
    setStage('rewards');
    setQuizIdx(0);
    setSelectedChoice(null);
    setResults([]);
  }, [invoice.ticketId, invoice.totalPayoutUsd, invoice.integrityBlocked, invoice.isReturnVisitDiagnostic]);

  useEffect(() => {
    if (invoice.integrityBlocked || stage !== 'rewards') return;
    const totalRows = lineItems.length;

    setAnimStage('entering');
    setRevealedRows(0);
    setCashLocked(false);
    setRankUpVisible(false);
    setDisplayPayout(0);
    setXpPct(startXpPctInit);

    let cancelled = false;
    let rafId = 0;
    const timers: number[] = [];

    const cancelAll = () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      for (const id of timers) window.clearTimeout(id);
      timers.length = 0;
    };
    animCleanupRef.current = cancelAll;

    const ROW_START_MS = 280;
    const ROW_STEP_MS = 320;
    const CASH_START_MS = ROW_START_MS + totalRows * ROW_STEP_MS + 140;
    const CASH_DUR_MS = 1150;
    const XP_START_MS = CASH_START_MS + CASH_DUR_MS + 180;
    const XP_DUR_MS = 1350;

    for (let i = 0; i < totalRows; i++) {
      timers.push(
        window.setTimeout(() => {
          if (cancelled) return;
          setAnimStage('rows');
          setRevealedRows(i + 1);
          audioCueRef.current('reward_tick');
        }, ROW_START_MS + i * ROW_STEP_MS)
      );
    }

    timers.push(
      window.setTimeout(() => {
        if (cancelled) return;
        setAnimStage('cash');
        const cashBegin = performance.now();
        const stepCash = () => {
          if (cancelled) return;
          const t = Math.min(1, (performance.now() - cashBegin) / CASH_DUR_MS);
          const eased = 1 - Math.pow(1 - t, 3);
          setDisplayPayout(Math.round(invoice.totalPayoutUsd * eased));
          if (t < 1) {
            rafId = requestAnimationFrame(stepCash);
          } else {
            setDisplayPayout(invoice.totalPayoutUsd);
            setCashLocked(true);
            audioCueRef.current('cash_register');
          }
        };
        rafId = requestAnimationFrame(stepCash);
      }, CASH_START_MS)
    );

    timers.push(
      window.setTimeout(() => {
        if (cancelled) return;
        setAnimStage('xp');
        const xpBegin = performance.now();
        let lastTickBucket = -1;
        let rankTriggered = false;
        const stepXp = () => {
          if (cancelled) return;
          const t = Math.min(1, (performance.now() - xpBegin) / XP_DUR_MS);
          const bucket = Math.min(8, Math.floor(t * 9));
          if (bucket > lastTickBucket && t < 0.98) {
            lastTickBucket = bucket;
            xpTickRef.current?.(t);
          }
          if (rankedUp) {
            if (t < 0.45) {
              const p1 = t / 0.45;
              setXpPct(startXpPctInit + (100 - startXpPctInit) * (1 - Math.pow(1 - p1, 2)));
            } else {
              if (!rankTriggered) {
                rankTriggered = true;
                setRankUpVisible(true);
                audioCueRef.current('level_up');
              }
              const p2 = (t - 0.45) / 0.55;
              setXpPct(targetXpPct * (1 - Math.pow(1 - p2, 3)));
            }
          } else {
            const eased = 1 - Math.pow(1 - t, 2.4);
            setXpPct(startXpPctInit + (targetXpPct - startXpPctInit) * eased);
          }
          if (t < 1) {
            rafId = requestAnimationFrame(stepXp);
          } else {
            setXpPct(targetXpPct);
            setAnimStage('done');
          }
        };
        rafId = requestAnimationFrame(stepXp);
      }, XP_START_MS)
    );

    return cancelAll;
  }, [invoice, stage, targetXpPct, startXpPctInit, rankedUp, lineItems.length]);

  const fastForwardRewards = () => {
    if (animStage === 'done') return;
    animCleanupRef.current();
    setRevealedRows(lineItems.length);
    setDisplayPayout(invoice.totalPayoutUsd);
    setCashLocked(true);
    setXpPct(targetXpPct);
    setRankUpVisible(rankedUp);
    setAnimStage('done');
    audioCueRef.current('cash_register');
  };

  if (invoice.integrityBlocked) {
    return (
      <div class="modal-backdrop job-complete-backdrop" onClick={onClose}>
        <div class="job-complete-shell blocked stage-enter" onClick={(ev) => ev.stopPropagation()}>
          <div class="job-complete-head">
            <div>
              <h3>Closeout Blocked — Return-to-Service Check</h3>
              <span class="settings-subtitle">
                Complete these safety and workmanship items before leaving the jobsite.
              </span>
            </div>
            <button class="primary" onClick={onClose}>Return to Jobsite</button>
          </div>
          <div class="job-complete-blocked-body">
            <div class="card" style={{ borderColor: '#f59e0b', padding: '16px' }}>
              <h4 style={{ color: '#fcd34d', marginBottom: '10px' }}>Action Required Before Sign-Off</h4>
              <ul class="blocked-list">
                {invoice.integrityBlockReasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
              {invoice.integrityBlockReasons.some((r) => /stow/i.test(r)) && (
                <p class="settings-help" style={{ marginTop: '10px', color: '#fde68a' }}>
                  Tip: Click <b>Stow All [X]</b> on the bottom dock (or press <b>X</b>) to pack up every tool, probe, and hose at once.
                </p>
              )}
            </div>
            <button class="primary" style={{ alignSelf: 'flex-end', padding: '10px 22px' }} onClick={onClose}>
              Back to Unit
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div class="modal-backdrop job-complete-backdrop">
      <div
        key={stage}
        data-testid="job-paystub"
        data-anim-stage={stage === 'rewards' ? animStage : undefined}
        data-revealed-rows={stage === 'rewards' ? revealedRows : undefined}
        class={`job-complete-shell success stage-enter ${stage === 'rewards' ? 'stage-rewards job-complete-stage-rewards' : 'stage-quiz job-complete-stage-quiz'}`}
        onClick={(ev) => ev.stopPropagation()}
      >
        <div class="job-complete-head">
          <div>
            <h3>
              {stage === 'rewards'
                ? isReturnVisit
                  ? 'Diagnostic Trip Logged — Return Visit Scheduled!'
                  : 'Work Order Complete!'
                : 'Post-Call Debrief Quiz'}
            </h3>
            <span class="settings-subtitle">
              {stage === 'rewards'
                ? `Ticket ${invoice.ticketId} • ${profile.rank} • ${profile.xp.toLocaleString()} XP`
                : `Ticket ${invoice.ticketId} • Step 2 of 2 • Field Standards Check`}
            </span>
          </div>
          <div class="stage-step-pills">
            <span class={`stage-pill ${stage === 'rewards' ? 'active' : 'done'}`}>
              {stage === 'rewards' ? '1' : '✓'} Paystub
            </span>
            {!isReturnVisit && debriefQuestions.length > 0 && (
              <span class={`stage-pill ${stage === 'quiz' ? 'active' : ''}`}>2 Quiz</span>
            )}
          </div>
        </div>

        {/* STAGE 1 — Job Paystub, S/A/B/C Grade Card & Animated XP Rank Bar */}
        {stage === 'rewards' && (
          <>
            <div
              class="rewards-stage-body"
              onClick={animStage !== 'done' ? fastForwardRewards : undefined}
              title={animStage !== 'done' ? 'Click anywhere to fast-forward rewards animation' : undefined}
            >
              <div class={`payout-hero-card rewards-hero-wide ${cashLocked ? 'cash-locked' : ''}`}>
                <div class="grade-badge-row">
                  <div
                    class={`job-grade-badge grade-${grade.toLowerCase()}`}
                    data-testid="job-grade-badge"
                    aria-label={`Job grade ${grade}`}
                  >
                    <span class="grade-letter">{isReturnVisit ? 'DX' : grade}</span>
                    <span class="grade-sub">
                      {isReturnVisit ? 'TRIP LOGGED' : `${GRADE_LABEL[grade]} • ${gradeMult.toFixed(2)}×`}
                    </span>
                  </div>
                </div>
                <div class="payout-hero-lbl">Net Cash Earned</div>
                <div class={`payout-hero-num ${cashLocked ? 'cash-locked' : ''}`}>${displayPayout}</div>
                <div class={`payout-hero-xp ${animStage === 'xp' || animStage === 'done' ? 'xp-active' : ''}`}>
                  +{invoice.xpEarned} XP
                </div>
                {rankedUp && rankUpVisible && (
                  <div class="level-up-banner rank-up-banner">
                    ★ RANK UP! {startProg.currentRank} → {endProg.currentRank}
                  </div>
                )}
                <div class="xp-bar-wrap">
                  <div class="xp-bar-meta">
                    <span>
                      {endProg.isMaxRank
                        ? `${endProg.currentRank} (Max Rank)`
                        : `${endProg.currentRank} → ${endProg.nextRank}`}
                    </span>
                    <span>
                      {endProg.isMaxRank
                        ? `${profile.xp.toLocaleString()} XP`
                        : `${profile.xp.toLocaleString()} / ${endProg.nextMinXp!.toLocaleString()} XP`}
                    </span>
                  </div>
                  <div class="xp-bar-track xp-bar-track-lg">
                    <div
                      class={`xp-bar-fill xp-bar-glow ${animStage === 'xp' ? 'xp-filling' : ''}`}
                      style={{ width: `${Math.max(4, xpPct)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div class="card payout-lines-card rewards-lines-wide">
                <div class="row-between">
                  <h4>{isReturnVisit ? 'Return-Visit Trip Receipt' : 'Job Paystub Breakdown'}</h4>
                  {animStage !== 'done' && (
                    <button
                      type="button"
                      class="btn-fast-forward"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        fastForwardRewards();
                      }}
                    >
                      Fast-Forward »
                    </button>
                  )}
                </div>
                {lineItems.map((item, idx) => {
                  const isRevealed = idx < revealedRows;
                  return (
                    <div
                      key={`${item.label}-${idx}`}
                      class={`payout-line-item ${item.cls ?? ''} ${isRevealed ? 'revealed' : 'pending'}`}
                    >
                      <span>{item.label}</span>
                      <span class="payout-line-right">
                        {item.floatTag && isRevealed && (
                          <span class="payout-float-badge">{item.floatTag}</span>
                        )}
                        <b>{item.value}</b>
                      </span>
                    </div>
                  );
                })}

                {isReturnVisit && invoice.followUpRecord && (
                  <div class="followup-receipt-note">
                    Saved to <b>Tablet [T] → Dispatch → Follow-Ups</b>. Acquire the{' '}
                    <b>{invoice.followUpRecord.requiredSpecialtyToolName}</b> to resume and collect the remaining{' '}
                    <b>${invoice.followUpRecord.remainingPayoutUsd}</b> + <b>+{invoice.followUpRecord.bonusXp} bonus XP</b>.
                  </div>
                )}

                {!isReturnVisit && safetyItems.length > 0 && (
                  <div class="paystub-craft-chips">
                    {safetyItems.map((si) => (
                      <span
                        key={si.label}
                        class={`paystub-craft-chip ${si.passed ? 'ok' : 'warn'}`}
                      >
                        {si.passed ? '✓' : '!'} {si.label}
                        {si.deltaPoints !== 0 ? ` (${si.deltaPoints > 0 ? '+' : ''}${si.deltaPoints})` : ''}
                      </span>
                    ))}
                  </div>
                )}

                {invoice.dailyScorecard && (
                  <div class="scorecard-pill" style={{ marginTop: '8px' }}>
                    {invoice.dailyScorecard}
                  </div>
                )}
              </div>
            </div>

            <div class="job-complete-footer">
              <button type="button" onClick={onReturnToMenu}>
                Main Menu
              </button>
              {!isReturnVisit && debriefQuestions.length > 0 ? (
                <button
                  type="button"
                  class="primary job-complete-cta"
                  onClick={() => setStage('quiz')}
                >
                  Continue to Debrief Quiz →
                </button>
              ) : (
                <button
                  type="button"
                  class="success job-complete-cta"
                  onClick={isReturnVisit ? onClose : onNextJob}
                >
                  {isReturnVisit ? 'Back to Dispatch' : nextJobLabel}
                </button>
              )}
            </div>
          </>
        )}

        {/* STAGE 2 — Dedicated Spacious Post-Call Debrief Quiz + Direct Next Job Handoff */}
        {stage === 'quiz' && currentQ && (
          <>
            <div class="quiz-stage-body">
              <div class="card quiz-hero-card quiz-hero-spacious">
                <div class="row-between" style={{ marginBottom: '8px' }}>
                  <div class="quiz-progress-meta" style={{ margin: 0 }}>
                    <span><b>Question {quizIdx + 1} / {debriefQuestions.length}</b></span>
                    <span class="quiz-citation-badge">{currentQ.authoritativeCitation}</span>
                  </div>
                  <div class="quiz-pips">
                    {debriefQuestions.map((dq, i) => {
                      const r = results[i];
                      return (
                        <span
                          key={dq.id}
                          class={`quiz-pip ${r === 'correct' ? 'correct' : r === 'wrong' ? 'wrong' : i === quizIdx ? 'active' : ''}`}
                        >
                          {i + 1}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <p class="quiz-question-text quiz-question-lg">{currentQ.question}</p>

                <div class="quiz-choices">
                  {currentQ.choices.map((ch, idx) => {
                    let cls = 'quiz-choice-btn';
                    if (answered) {
                      if (idx === currentQ.correctIndex) cls += ' quiz-choice-correct';
                      else if (idx === selectedChoice) cls += ' quiz-choice-wrong';
                      else cls += ' quiz-choice-dim';
                    }
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={answered}
                        class={cls}
                        onClick={() => {
                          const ok = idx === currentQ.correctIndex;
                          setSelectedChoice(idx);
                          setResults((prev) => {
                            const next = [...prev];
                            next[quizIdx] = ok ? 'correct' : 'wrong';
                            return next;
                          });
                          onAnswerQuiz(currentQ.id, ok);
                          onQuizAudioCue(ok ? 'quiz_correct' : 'quiz_wrong');
                        }}
                      >
                        <span class="quiz-choice-letter">{String.fromCharCode(65 + idx)}</span>
                        <span class="quiz-choice-text">{ch}</span>
                        {answered && idx === currentQ.correctIndex && <span class="quiz-choice-mark">✓</span>}
                        {answered && idx === selectedChoice && idx !== currentQ.correctIndex && <span class="quiz-choice-mark">✗</span>}
                      </button>
                    );
                  })}
                </div>

                {answered && (
                  <div class={`quiz-explain-card ${wasCorrect ? 'ok' : 'err'}`}>
                    <div class="quiz-explain-head">
                      <b>{wasCorrect ? '✓ Spot On!' : '✗ Not quite — review this:'}</b>
                      <span class="quiz-citation-badge">{currentQ.authoritativeCitation}</span>
                    </div>
                    <p>{currentQ.explanation}</p>
                  </div>
                )}

                {allQuizAnswered && (
                  <div class="debrief-score-banner">
                    <b>{correctCount}/{debriefQuestions.length} Correct</b>
                    <span>• +{invoice.xpEarned} XP Earned • Field Debrief Complete</span>
                  </div>
                )}
              </div>
            </div>

            <div class="job-complete-footer">
              <button type="button" onClick={onReturnToMenu}>
                Main Menu
              </button>
              {quizIdx < debriefQuestions.length - 1 ? (
                <button
                  type="button"
                  class="primary job-complete-cta"
                  disabled={!answered}
                  onClick={() => {
                    setQuizIdx((prev) => prev + 1);
                    setSelectedChoice(null);
                  }}
                >
                  Next Question →
                </button>
              ) : (
                <button
                  type="button"
                  class="success job-complete-cta"
                  disabled={!allQuizAnswered}
                  onClick={onNextJob}
                >
                  {nextJobLabel}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
