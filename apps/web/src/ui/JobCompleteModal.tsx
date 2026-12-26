import { useEffect, useRef, useState } from 'preact/hooks';
import { CareerProfile, InvoiceBreakdown, QuizItem } from '@hvac/schema';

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

const XP_PER_LEVEL = 250;

type RewardsAnimStage = 'entering' | 'rows' | 'cash' | 'xp' | 'done';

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
  const [xpPct, setXpPct] = useState(() => {
    const startXp = prevProfile?.xp ?? Math.max(0, profile.xp - invoice.xpEarned);
    return ((startXp % XP_PER_LEVEL) / XP_PER_LEVEL) * 100;
  });
  const [quizIdx, setQuizIdx] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [results, setResults] = useState<Array<'correct' | 'wrong'>>([]);

  const startLevel = prevProfile?.level ?? profile.level;
  const leveledUp = !invoice.integrityBlocked && profile.level > startLevel;
  const targetXpPct = ((profile.xp % XP_PER_LEVEL) / XP_PER_LEVEL) * 100;

  // Track active choreography timers/rAF so Fast-Forward or unmount cancels cleanly
  const animCleanupRef = useRef<() => void>(() => {});
  const audioCueRef = useRef(onQuizAudioCue);
  audioCueRef.current = onQuizAudioCue;
  const xpTickRef = useRef(onXpTick);
  xpTickRef.current = onXpTick;

  const currentQ = debriefQuestions[quizIdx];
  const answered = selectedChoice !== null;
  const wasCorrect = currentQ ? selectedChoice === currentQ.correctIndex : false;
  const allQuizAnswered =
    debriefQuestions.length > 0 &&
    results.length === debriefQuestions.length &&
    results.every((r) => r === 'correct' || r === 'wrong');
  const correctCount = results.filter((r) => r === 'correct').length;

  const lineItems: Array<{ label: string; value: string; floatTag?: string; cls?: string }> = [
    { label: 'Base Payout', value: `$${invoice.basePayoutUsd}`, floatTag: invoice.basePayoutUsd > 0 ? `+$${invoice.basePayoutUsd}` : undefined },
    { label: 'Precision Bonus', value: `+$${invoice.precisionBonusUsd}`, floatTag: invoice.precisionBonusUsd > 0 ? `+$${invoice.precisionBonusUsd}` : undefined, cls: 'bonus' },
    { label: 'Safety (Live-Dead-Live)', value: `+$${invoice.safetyBonusUsd}`, floatTag: invoice.safetyBonusUsd > 0 ? `+$${invoice.safetyBonusUsd}` : undefined, cls: 'bonus' },
    { label: 'Speed Bonus', value: `+$${invoice.speedBonusUsd}`, floatTag: invoice.speedBonusUsd > 0 ? `+$${invoice.speedBonusUsd}` : undefined, cls: 'bonus' }
  ];
  if (invoice.wastedPartsDeductionUsd > 0) {
    lineItems.push({ label: 'Wasted Parts / Unreturned', value: `-$${invoice.wastedPartsDeductionUsd}`, cls: 'deduct' });
  }
  if (invoice.loanerFeesUsd > 0) {
    lineItems.push({ label: 'Loaner Tool Fee', value: `-$${invoice.loanerFeesUsd}`, cls: 'deduct' });
  }
  if (invoice.epaFinesUsd > 0) {
    lineItems.push({ label: 'EPA 40 CFR 84 Fine', value: `-$${invoice.epaFinesUsd}`, cls: 'deduct' });
  }

  // Reset stage & quiz state when a new invoice arrives
  useEffect(() => {
    setStage('rewards');
    setQuizIdx(0);
    setSelectedChoice(null);
    setResults([]);
  }, [invoice.ticketId, invoice.totalPayoutUsd, invoice.integrityBlocked]);

  // Choreographed Stage 1 sequence:
  //   0–350 ms: card entrance
  //   350 ms+: payout rows pop in one-by-one (420 ms apart) w/ coin ticks
  //   +180 ms: total cash rolls up over 1,350 ms -> Cash Register "Cha-Ching!" + glow pulse
  //   +220 ms: Career XP bar fills over 1,550 ms w/ rising harp ticks (+ Rank Up burst!)
  useEffect(() => {
    if (invoice.integrityBlocked || stage !== 'rewards') return;
    const startXp = prevProfile?.xp ?? Math.max(0, profile.xp - invoice.xpEarned);
    const startXpPct = ((startXp % XP_PER_LEVEL) / XP_PER_LEVEL) * 100;
    const totalRows = lineItems.length;

    setAnimStage('entering');
    setRevealedRows(0);
    setCashLocked(false);
    setRankUpVisible(false);
    setDisplayPayout(0);
    setXpPct(startXpPct);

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

    const ROW_START_MS = 350;
    const ROW_STEP_MS = 420;
    const CASH_START_MS = ROW_START_MS + totalRows * ROW_STEP_MS + 180;
    const CASH_DUR_MS = 1350;
    const XP_START_MS = CASH_START_MS + CASH_DUR_MS + 220;
    const XP_DUR_MS = 1550;

    // 1. Staggered line item reveals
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

    // 2. Smooth rolling total cash counter + Cha-Ching lock-in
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

    // 3. Smooth Career XP bar fill + rising harp chimes + Rank Up overflow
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
          if (leveledUp) {
            if (t < 0.45) {
              const p1 = t / 0.45;
              setXpPct(startXpPct + (100 - startXpPct) * (1 - Math.pow(1 - p1, 2)));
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
            setXpPct(startXpPct + (targetXpPct - startXpPct) * eased);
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
  }, [invoice, stage, targetXpPct, lineItems.length]);

  const fastForwardRewards = () => {
    if (animStage === 'done') return;
    animCleanupRef.current();
    setRevealedRows(lineItems.length);
    setDisplayPayout(invoice.totalPayoutUsd);
    setCashLocked(true);
    setXpPct(targetXpPct);
    setRankUpVisible(leveledUp);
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
        data-anim-stage={stage === 'rewards' ? animStage : undefined}
        data-revealed-rows={stage === 'rewards' ? revealedRows : undefined}
        class={`job-complete-shell success stage-enter ${stage === 'rewards' ? 'stage-rewards job-complete-stage-rewards' : 'stage-quiz job-complete-stage-quiz'}`}
        onClick={(ev) => ev.stopPropagation()}
      >
        <div class="job-complete-head">
          <div>
            <h3>{stage === 'rewards' ? 'Work Order Complete!' : 'Post-Call Debrief Quiz'}</h3>
            <span class="settings-subtitle">
              {stage === 'rewards'
                ? `Ticket ${invoice.ticketId} • ${profile.rank} Lv${profile.level}`
                : `Ticket ${invoice.ticketId} • Step 2 of 2 • Field Standards Check`}
            </span>
          </div>
          <div class="stage-step-pills">
            <span class={`stage-pill ${stage === 'rewards' ? 'active' : 'done'}`}>
              {stage === 'rewards' ? '1' : '✓'} Rewards
            </span>
            {debriefQuestions.length > 0 && (
              <span class={`stage-pill ${stage === 'quiz' ? 'active' : ''}`}>2 Quiz</span>
            )}
          </div>
        </div>

        {/* STAGE 1 — Choreographed Rewards, Rolling Cash Counter & Animated XP Bar (NO Quiz Questions) */}
        {stage === 'rewards' && (
          <>
            <div
              class="rewards-stage-body"
              onClick={animStage !== 'done' ? fastForwardRewards : undefined}
              title={animStage !== 'done' ? 'Click anywhere to fast-forward rewards animation' : undefined}
            >
              <div class={`payout-hero-card rewards-hero-wide ${cashLocked ? 'cash-locked' : ''}`}>
                <div class="payout-hero-lbl">Total Earned</div>
                <div class={`payout-hero-num ${cashLocked ? 'cash-locked' : ''}`}>${displayPayout}</div>
                <div class={`payout-hero-xp ${animStage === 'xp' || animStage === 'done' ? 'xp-active' : ''}`}>
                  +{invoice.xpEarned} XP
                </div>
                {leveledUp && rankUpVisible && (
                  <div class="level-up-banner rank-up-banner">
                    ★ RANK UP! Lv {startLevel} → Lv {profile.level} ({profile.rank})
                  </div>
                )}
                <div class="xp-bar-wrap">
                  <div class="xp-bar-meta">
                    <span>{profile.rank} • Lv {profile.level}</span>
                    <span>{profile.xp % XP_PER_LEVEL} / {XP_PER_LEVEL} XP</span>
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
                  <h4>Invoice Breakdown</h4>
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
                      key={item.label}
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
              {debriefQuestions.length > 0 ? (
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
                  onClick={onNextJob}
                >
                  {nextJobLabel}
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
