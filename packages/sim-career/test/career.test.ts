import { describe, expect, it } from 'vitest';
import {
  CareerCalendarStateSchema,
  PITCO_SG14_APPLIANCE_ID,
  ScenarioEnvironmentConfigSchema
} from '@hvac/schema';
import {
  advanceCareerCalendar,
  applyInvoiceToProfile,
  calculateJobInvoice,
  CLIMATE_REGION_PROFILES,
  createInitialCareerCalendar,
  createInitialCareerProfile,
  createNewFsrsCard,
  DEFAULT_CLIMATE_REGION_ID,
  formatCalendarDate,
  fsrsRetrievability,
  generateDailyChallengeTicket,
  generateJobsiteVariation,
  generateScenarioEnvironment,
  getClimateRegionProfile,
  getDailySeedForDate,
  KITCHEN_LAYOUT_PRESETS,
  purchaseTool,
  reviewFsrsCard,
  runWorkspaceIntegrityCheck,
  scheduleCallbacksFromManifest,
  seasonFromDayOfYear,
  selectPostJobQuizItems,
  TUTORIAL_FIXED_ENVIRONMENTS,
  YARD_LAYOUT_PRESETS
} from '../src/index.js';

describe('Workspace Integrity & Delayed Callbacks', () => {
  it('blocks Apprentice closeout when screws or panels are left off', () => {
    const res = runWorkspaceIntegrityCheck(
      {
        ticketId: 'T-1',
        applianceId: 'carrier_24sca536_3ton',
        fastenersInstalled: 2,
        fastenersRequired: 4,
        panelsReinstalled: false,
        toolsLeftInUnit: ['driver_5_16'],
        jumpersLeftInUnit: ['R-Y'],
        maxSpadeResistanceOhm: 0.05,
        capacitorDischargedBeforeTest: true,
        liveDeadLiveCompleted: true,
        vacuumMicronsFinal: 350,
        vacuumDecayPassed: true,
        epaLeakLogSubmitted: true,
        epaLeakLogRequired: false,
        condenserCleaned: true,
        leakRepaired: true,
        activeFaultIdsRemaining: [],
        wastedParts: [],
        safetyViolations: [],
        elapsedSec: 180,
        refrigerantAddedLbs: 0,
        nitrogenPurgedOnRepair: true,
        usedLoanerRecovery: false,
        chargeMethodViolation: false
      },
      'apprentice'
    );
    expect(res.blocked).toBe(true);
    expect(res.lostTools).toContain('driver_5_16');
    expect(res.leftJumpers).toContain('R-Y');
  });

  it('schedules delayed callback 2 days later for loose high-resistance spade', () => {
    const cb = scheduleCallbacksFromManifest(
      {
        ticketId: 'T-2',
        applianceId: 'carrier_24sca536_3ton',
        fastenersInstalled: 4,
        fastenersRequired: 4,
        panelsReinstalled: true,
        toolsLeftInUnit: [],
        jumpersLeftInUnit: [],
        maxSpadeResistanceOhm: 2.2,
        capacitorDischargedBeforeTest: true,
        liveDeadLiveCompleted: true,
        vacuumMicronsFinal: 350,
        vacuumDecayPassed: true,
        epaLeakLogSubmitted: true,
        epaLeakLogRequired: false,
        condenserCleaned: true,
        leakRepaired: true,
        activeFaultIdsRemaining: [],
        wastedParts: [],
        safetyViolations: [],
        elapsedSec: 220,
        refrigerantAddedLbs: 0,
        nitrogenPurgedOnRepair: true,
        usedLoanerRecovery: false,
        chargeMethodViolation: false
      },
      10
    );
    expect(cb).not.toBeNull();
    expect(cb!.dueInGameDay).toBe(12);
    expect(cb!.category).toBe('workmanship');
  });

  it('enforces strict $0 penalty and zero callbacks on Safe Mistake Lab tickets', () => {
    const inv = calculateJobInvoice(
      {
        ticketId: 'LAB-01',
        title: 'Mistake Lab 1',
        careerTier: 1,
        customerName: 'Safe Training Bench',
        siteType: 'residential_pad',
        ambientTempF: 82,
        elevationFt: 0,
        applianceId: 'carrier_24sca536_3ton',
        activeFaultIds: [],
        customerComplaint: 'Practice live-Ω safely.',
        basePayoutUsd: 0,
        isOnboarding: true,
        isMistakeLab: true,
        epaLeakLogRequired: false
      },
      {
        ticketId: 'LAB-01',
        applianceId: 'carrier_24sca536_3ton',
        fastenersInstalled: 0,
        fastenersRequired: 4,
        panelsReinstalled: false,
        toolsLeftInUnit: ['meter_klein_mm325'],
        jumpersLeftInUnit: ['R-Y'],
        maxSpadeResistanceOhm: 2.5,
        capacitorDischargedBeforeTest: false,
        liveDeadLiveCompleted: false,
        vacuumMicronsFinal: 760000,
        vacuumDecayPassed: false,
        epaLeakLogSubmitted: false,
        epaLeakLogRequired: false,
        condenserCleaned: false,
        leakRepaired: false,
        activeFaultIdsRemaining: ['ac_blown_3a_fuse'],
        wastedParts: ['cap_dual_45_5'],
        safetyViolations: ['Live-Ω meter fuse rupture'],
        elapsedSec: 120,
        refrigerantAddedLbs: 0,
        nitrogenPurgedOnRepair: true,
        usedLoanerRecovery: false,
        chargeMethodViolation: false
      },
      'master',
      5
    );
    expect(inv.integrityBlocked).toBe(false);
    expect(inv.wastedPartsDeductionUsd).toBe(0);
    expect(inv.epaFinesUsd).toBe(0);
    expect(inv.trustDelta).toBe(0);
    expect(inv.scheduledCallback).toBeNull();
    expect(inv.totalPayoutUsd).toBe(0);
    expect(inv.xpEarned).toBe(25);
  });

  it('blocks closeout when LOTO padlock, disconnect block, or disconnect door is not restored', () => {
    const base = {
      ticketId: 'OB-01',
      applianceId: 'carrier_24sca536_3ton',
      fastenersInstalled: 4,
      fastenersRequired: 4,
      panelsReinstalled: true,
      lotoStillInstalled: false,
      disconnectClosed: true,
      disconnectDoorClosed: true,
      toolsLeftInUnit: [],
      jumpersLeftInUnit: [],
      maxSpadeResistanceOhm: 0.05,
      capacitorDischargedBeforeTest: true,
      liveDeadLiveCompleted: true,
      vacuumMicronsFinal: 350,
      vacuumDecayPassed: true,
      epaLeakLogSubmitted: true,
      epaLeakLogRequired: false,
      condenserCleaned: true,
      leakRepaired: true,
      activeFaultIdsRemaining: [],
      wastedParts: [],
      safetyViolations: [],
      elapsedSec: 180,
      refrigerantAddedLbs: 0,
      nitrogenPurgedOnRepair: true,
      usedLoanerRecovery: false,
      chargeMethodViolation: false
    };

    expect(runWorkspaceIntegrityCheck(base, 'apprentice').blocked).toBe(false);
    expect(runWorkspaceIntegrityCheck({ ...base, lotoStillInstalled: true }, 'apprentice').blocked).toBe(true);
    expect(runWorkspaceIntegrityCheck({ ...base, disconnectClosed: false }, 'apprentice').blocked).toBe(true);
    expect(runWorkspaceIntegrityCheck({ ...base, disconnectDoorClosed: false }, 'apprentice').blocked).toBe(true);
    expect(runWorkspaceIntegrityCheck({ ...base, toolsLeftInUnit: ['meter_klein_mm325'] }, 'apprentice').blocked).toBe(true);
    expect(runWorkspaceIntegrityCheck({ ...base, toolsLeftInUnit: ['meter_klein_mm325'] }, 'journeyman').blocked).toBe(false);
  });

  it('selects strictly matching post-job quiz concepts when enough direct matches exist', () => {
    const bank = [
      { id: '1', track: 'electrical_ladder' as const, conceptId: 'loto_safety', question: 'Q1', choices: ['a', 'b', 'c', 'd'] as [string, string, string, string], correctIndex: 0 as const, explanation: 'E1', authoritativeCitation: 'OSHA' },
      { id: '2', track: 'electrical_ladder' as const, conceptId: 'live_dead_live', question: 'Q2', choices: ['a', 'b', 'c', 'd'] as [string, string, string, string], correctIndex: 0 as const, explanation: 'E2', authoritativeCitation: 'NFPA' },
      { id: '3', track: 'electrical_ladder' as const, conceptId: 'workmanship_bag', question: 'Q3', choices: ['a', 'b', 'c', 'd'] as [string, string, string, string], correctIndex: 0 as const, explanation: 'E3', authoritativeCitation: 'OEM' },
      { id: '4', track: 'epa608_core' as const, conceptId: 'epa_leak_rules', question: 'Q4', choices: ['a', 'b', 'c', 'd'] as [string, string, string, string], correctIndex: 0 as const, explanation: 'E4', authoritativeCitation: 'EPA' }
    ];
    const picked = selectPostJobQuizItems(bank, ['loto_safety', 'live_dead_live', 'workmanship_bag'], 3);
    expect(picked.map((q) => q.conceptId)).toEqual(['loto_safety', 'live_dead_live', 'workmanship_bag']);
  });
});

describe('FSRS Spaced Repetition Scheduler', () => {
  it('increases stability on Good/Easy ratings and decays retrievability predictably', () => {
    let card = createNewFsrsCard();
    for (let i = 0; i < 4; i++) {
      card = reviewFsrsCard(card, 3);
    }
    expect(card.stabilityDays).toBeGreaterThan(10);
    expect(fsrsRetrievability(card, 0)).toBeCloseTo(1, 5);
    expect(fsrsRetrievability(card, card.stabilityDays)).toBeCloseTo(0.9, 2);

    const lapsed = reviewFsrsCard(card, 1);
    expect(lapsed.stabilityDays).toBeLessThan(card.stabilityDays);
    expect(lapsed.lapses).toBe(1);
  });
});

describe('Seeded Jobsite Variation Generator', () => {
  it('produces deterministic variations per seed and protects onboarding tickets', () => {
    const a1 = generateJobsiteVariation('DAILY-2026-12-24', { isOnboarding: false, careerTier: 2 });
    const a2 = generateJobsiteVariation('DAILY-2026-12-24', { isOnboarding: false, careerTier: 2 });
    expect(a1).toEqual(a2);

    const ob = generateJobsiteVariation('OB-01', { isOnboarding: true, careerTier: 3 });
    expect(ob.nameplateWear).toBe(0);
    expect(ob.installerWireColorQuirk).toBe(false);
    expect(ob.unitAge).not.toBe('weathered');

    const seeds = new Set(
      ['S-1', 'S-2', 'S-3', 'S-4', 'S-5', 'S-6', 'S-7', 'S-8', 'S-9', 'S-10'].map(
        (s) =>
          `${generateJobsiteVariation(s, { isOnboarding: false }).cabinetFinish.label}|${generateJobsiteVariation(s, { isOnboarding: false }).lightingMood.label}|${generateJobsiteVariation(s, { isOnboarding: false }).housePalette.label}`
      )
    );
    expect(seeds.size).toBeGreaterThan(1);
  });
});

describe('Hands-On Swap Closeout Gates, Daily Challenge & Clean-Slate Career Reset', () => {
  const cleanManifest = {
    ticketId: 'T-SWAP',
    applianceId: 'carrier_24sca536_3ton',
    fastenersInstalled: 8,
    fastenersRequired: 8,
    panelsReinstalled: true,
    lotoStillInstalled: false,
    disconnectClosed: true,
    disconnectDoorClosed: true,
    toolsLeftInUnit: [],
    jumpersLeftInUnit: [],
    maxSpadeResistanceOhm: 0.05,
    capacitorDischargedBeforeTest: true,
    liveDeadLiveCompleted: true,
    vacuumMicronsFinal: 350,
    vacuumDecayPassed: true,
    epaLeakLogSubmitted: true,
    epaLeakLogRequired: false,
    condenserCleaned: true,
    leakRepaired: true,
    activeFaultIdsRemaining: [],
    wastedParts: [],
    safetyViolations: [],
    elapsedSec: 180,
    refrigerantAddedLbs: 0,
    nitrogenPurgedOnRepair: true,
    usedLoanerRecovery: false,
    chargeMethodViolation: false
  };

  it('blocks Apprentice closeout for uninstalled parts, missing mount screws, detached/staged wires, and miswires', () => {
    expect(runWorkspaceIntegrityCheck(cleanManifest, 'apprentice').blocked).toBe(false);
    expect(runWorkspaceIntegrityCheck({ ...cleanManifest, uninstalledParts: ['cap_dual'] }, 'apprentice').blocked).toBe(true);
    expect(runWorkspaceIntegrityCheck({ ...cleanManifest, componentScrewsMissing: 2 }, 'apprentice').blocked).toBe(true);
    expect(runWorkspaceIntegrityCheck({ ...cleanManifest, detachedWireCount: 1 }, 'apprentice').blocked).toBe(true);
    expect(runWorkspaceIntegrityCheck({ ...cleanManifest, miswiredCount: 2 }, 'apprentice').blocked).toBe(true);

    // Journeyman logs warnings and penalizes trust rather than hard-blocking
    const jm = runWorkspaceIntegrityCheck({ ...cleanManifest, miswiredCount: 2, componentScrewsMissing: 1 }, 'journeyman');
    expect(jm.blocked).toBe(false);
    expect(jm.warnings.length).toBeGreaterThanOrEqual(2);
    expect(jm.trustPenalty).toBeGreaterThan(0);
  });

  it('guarantees clean-slate career reset and safe progression/purchase invariants', () => {
    const baseline = [
      { id: 'bag_0', name: 'Tote', brand: 'Gen', tier: 'baseline' as const, category: 'bag' as const, priceUsd: 0, zeroLockoutBaselineId: 'bag_0', speedMultiplier: 1, summary: 's', capabilities: {} },
      { id: 'meter_pro', name: 'Pro Meter', brand: 'Fluke', tier: 'pro' as const, category: 'meter' as const, priceUsd: 249, zeroLockoutBaselineId: 'meter_0', speedMultiplier: 1.4, summary: 's', capabilities: {} },
      { id: 'meter_0', name: 'Basic Meter', brand: 'Klein', tier: 'baseline' as const, category: 'meter' as const, priceUsd: 0, zeroLockoutBaselineId: 'meter_0', speedMultiplier: 1, summary: 's', capabilities: {} }
    ];
    const fresh = createInitialCareerProfile(baseline);
    expect(fresh.level).toBe(1);
    expect(fresh.xp).toBe(0);
    expect(fresh.cashUsd).toBe(250);
    expect(fresh.inGameDay).toBe(1);
    expect(fresh.completedTicketIds).toEqual([]);
    expect(fresh.pendingCallbacks).toEqual([]);
    expect(fresh.onboardingComplete).toBe(false);
    expect(fresh.ownedToolIds).toEqual(['bag_0', 'meter_0']);

    const bought = purchaseTool(fresh, baseline[1]);
    expect(bought).not.toBeNull();
    expect(bought!.cashUsd).toBe(1);
    expect(bought!.ownedToolIds).toContain('meter_pro');
    // Re-purchasing owned tool is idempotent
    expect(purchaseTool(bought!, baseline[1])!.cashUsd).toBe(1);

    // Insufficient funds rejected cleanly
    expect(purchaseTool({ ...fresh, cashUsd: 10 }, baseline[1])).toBeNull();

    // Invoice application increments day & marks completed ticket
    const ticket = generateDailyChallengeTicket(
      [
        {
          id: 'f1',
          title: 'Test Fault',
          applianceId: 'carrier_24sca536_3ton',
          targetPartId: 'cap_dual_45_5',
          severity: 'beginner',
          category: 'electrical',
          parameterMutations: {},
          visualCueId: 'v',
          symptoms: ['House is warm and air feels lukewarm.'],
          rootCauseExplanation: 'rc',
          recommendedRepairAction: 'fix',
          requiredBaselineTools: ['driver', 'meter'],
          linkedConceptIds: ['capacitor_testing'],
          compatibleSecondaryFaultIds: []
        }
      ],
      '2026-12-25'
    );
    const inv = calculateJobInvoice(ticket, cleanManifest, 'apprentice', fresh.inGameDay);
    const next = applyInvoiceToProfile(fresh, ticket, inv);
    expect(next.inGameDay).toBe(2);
    expect(next.calendar?.inGameDay).toBe(2);
    expect(next.calendar?.dateLabel).toBe('Jun 16');
    expect(next.completedTicketIds).toContain(ticket.ticketId);
    expect(next.dailyCompletedDates).toContain('2026-12-25');
  });
});

describe('Climate Profiles, Calendar Progression & Deterministic Scenario Seed Engine', () => {
  it('provides baseline and extensible regional climate profiles', () => {
    expect(DEFAULT_CLIMATE_REGION_ID).toBe('us_temperate_baseline');
    const baseline = getClimateRegionProfile();
    expect(baseline.seasons.spring.minF).toBe(58);
    expect(baseline.seasons.spring.maxF).toBe(78);
    expect(baseline.seasons.summer.minF).toBe(82);
    expect(baseline.seasons.summer.maxF).toBe(104);
    expect(baseline.seasons.fall.minF).toBe(54);
    expect(baseline.seasons.fall.maxF).toBe(76);
    expect(baseline.seasons.winter.minF).toBe(34);
    expect(baseline.seasons.winter.maxF).toBe(56);
    expect(Object.keys(CLIMATE_REGION_PROFILES)).toContain('us_az_southwest');
    expect(Object.keys(CLIMATE_REGION_PROFILES)).toContain('us_mn_upper_midwest');
    expect(getClimateRegionProfile('nonexistent_region').id).toBe(DEFAULT_CLIMATE_REGION_ID);
  });

  it('initializes calendar on Jun 15 summer and advances across months, seasons, and years', () => {
    const start = createInitialCareerCalendar();
    expect(start.inGameDay).toBe(1);
    expect(start.dayOfYear).toBe(166);
    expect(start.season).toBe('summer');
    expect(start.dateLabel).toBe('Jun 15');
    expect(formatCalendarDate(2026, 1)).toBe('Jan 1');
    expect(seasonFromDayOfYear(15)).toBe('winter');
    expect(seasonFromDayOfYear(100)).toBe('spring');
    expect(seasonFromDayOfYear(200)).toBe('summer');
    expect(seasonFromDayOfYear(280)).toBe('fall');

    const fall = advanceCareerCalendar(start, 90);
    expect(fall.season).toBe('fall');
    expect(fall.inGameDay).toBe(91);

    const nextYear = advanceCareerCalendar(start, 210);
    expect(nextYear.year).toBe(2027);
    expect(nextYear.season).toBe('winter');
    expect(nextYear.inGameDay).toBe(211);
  });

  it('preserves fixed tutorial environments and deterministically generates yard/kitchen scenarios', () => {
    expect(TUTORIAL_FIXED_ENVIRONMENTS['OB-01'].ambientTempF).toBe(84);
    expect(TUTORIAL_FIXED_ENVIRONMENTS['OB-04'].ambientTempF).toBe(95);
    expect(TUTORIAL_FIXED_ENVIRONMENTS['FRY-01'].layoutPreset).toBe('wide_chain_cookline');
    expect(TUTORIAL_FIXED_ENVIRONMENTS['FRY-03'].ambientTempF).toBe(90);
    expect(TUTORIAL_FIXED_ENVIRONMENTS['LAB-04'].layoutPreset).toBe('open_patio');

    const dailyA = getDailySeedForDate('2026-12-26');
    const dailyB = getDailySeedForDate('2026-12-26');
    expect(dailyA).toBe(dailyB);

    const env1 = generateScenarioEnvironment({
      applianceId: 'carrier_24sca536_3ton',
      seedSource: 'daily_date',
      dateIso: '2026-12-26'
    });
    const env2 = generateScenarioEnvironment({
      applianceId: 'carrier_24sca536_3ton',
      seedSource: 'daily_date',
      dateIso: '2026-12-26'
    });
    expect(env1).toEqual(env2);
    expect(YARD_LAYOUT_PRESETS).toContain(env1.layoutPreset);
    expect(env1.ambientTempF).toBeGreaterThanOrEqual(50);
    expect(env1.ambientTempF).toBeLessThanOrEqual(112);

    const fryEnv = generateScenarioEnvironment({
      applianceId: 'pitco_sg14_gas_fryer',
      seedSource: 'sandbox_rng',
      seed: 'KITCHEN-TEST-42'
    });
    expect(KITCHEN_LAYOUT_PRESETS).toContain(fryEnv.layoutPreset);
    expect(fryEnv.ambientTempF).toBeGreaterThanOrEqual(74);
    expect(fryEnv.ambientTempF).toBeLessThanOrEqual(104);

    // Career mode binds season & realistic ambient temperature to calendar
    const winterCal = advanceCareerCalendar(createInitialCareerCalendar(), 200);
    const winterAc = generateScenarioEnvironment({
      applianceId: 'carrier_24sca536_3ton',
      seedSource: 'career_calendar',
      calendar: winterCal,
      ticketId: 'DISP-WINTER'
    });
    expect(winterAc.season).toBe('winter');
    expect(winterAc.calendarDateLabel).toBe(winterCal.dateLabel);
    expect(winterAc.ambientTempF).toBeGreaterThanOrEqual(50);
    expect(winterAc.ambientTempF).toBeLessThanOrEqual(56);

    // Sandbox explicit overrides bypass fixed tutorial config
    const overrideEnv = generateScenarioEnvironment({
      applianceId: 'carrier_24sca536_3ton',
      seedSource: 'sandbox_rng',
      ticketId: 'OB-01',
      overrides: { layoutPreset: 'side_yard_alley', ambientTempF: 102 }
    });
    expect(overrideEnv.layoutPreset).toBe('side_yard_alley');
    expect(overrideEnv.ambientTempF).toBe(102);
  });

  it('keeps Career Calendar & seasonal climate consistent across 12 consecutive calls and all 4 season transitions', () => {
    const baselineTools = [
      { id: 'bag_0', name: 'Tote', brand: 'Gen', tier: 'baseline' as const, category: 'bag' as const, priceUsd: 0, zeroLockoutBaselineId: 'bag_0', speedMultiplier: 1, summary: 's', capabilities: {} },
      { id: 'meter_0', name: 'Meter', brand: 'Klein', tier: 'baseline' as const, category: 'meter' as const, priceUsd: 0, zeroLockoutBaselineId: 'meter_0', speedMultiplier: 1, summary: 's', capabilities: {} }
    ];
    let profile = createInitialCareerProfile(baselineTools);
    expect(profile.calendar).toBeDefined();
    expect(() => CareerCalendarStateSchema.parse(profile.calendar)).not.toThrow();

    const baseManifest = {
      ticketId: 'CALL',
      applianceId: 'carrier_24sca536_3ton',
      fastenersInstalled: 8,
      fastenersRequired: 8,
      panelsReinstalled: true,
      lotoStillInstalled: false,
      disconnectClosed: true,
      disconnectDoorClosed: true,
      toolsLeftInUnit: [],
      jumpersLeftInUnit: [],
      maxSpadeResistanceOhm: 0.05,
      capacitorDischargedBeforeTest: true,
      liveDeadLiveCompleted: true,
      vacuumMicronsFinal: 350,
      vacuumDecayPassed: true,
      epaLeakLogSubmitted: true,
      epaLeakLogRequired: false,
      condenserCleaned: true,
      leakRepaired: true,
      activeFaultIdsRemaining: [],
      wastedParts: [],
      safetyViolations: [],
      elapsedSec: 180,
      refrigerantAddedLbs: 0,
      nitrogenPurgedOnRepair: true,
      usedLoanerRecovery: false,
      chargeMethodViolation: false
    };

    let prevDayOfYear = profile.calendar!.dayOfYear;
    for (let call = 1; call <= 12; call++) {
      const ticket = {
        ticketId: `CAREER-CALL-${call}`,
        title: `Career Call #${call}`,
        careerTier: 1 as const,
        customerName: `Customer ${call}`,
        siteType: 'residential_pad' as const,
        ambientTempF: 85,
        elevationFt: 0,
        applianceId: 'carrier_24sca536_3ton',
        activeFaultIds: [],
        customerComplaint: 'System not cooling.',
        basePayoutUsd: 150,
        epaLeakLogRequired: false
      };
      const inv = calculateJobInvoice(ticket, { ...baseManifest, ticketId: ticket.ticketId }, 'apprentice', profile.inGameDay);
      profile = applyInvoiceToProfile(profile, ticket, inv);
      expect(profile.inGameDay).toBe(call + 1);
      expect(profile.calendar!.inGameDay).toBe(profile.inGameDay);
      expect(profile.calendar!.dayOfYear).toBe(prevDayOfYear + 1);
      prevDayOfYear = profile.calendar!.dayOfYear;
      expect(() => CareerCalendarStateSchema.parse(profile.calendar)).not.toThrow();

      const env = generateScenarioEnvironment({
        applianceId: 'carrier_24sca536_3ton',
        seedSource: 'career_calendar',
        calendar: profile.calendar,
        ticketId: ticket.ticketId
      });
      expect(() => ScenarioEnvironmentConfigSchema.parse(env)).not.toThrow();
      expect(env.season).toBe(profile.calendar!.season);
      expect(env.calendarDateLabel).toBe(profile.calendar!.dateLabel);
      expect(env.ambientTempF).toBeGreaterThanOrEqual(50);
      expect(env.ambientTempF).toBeLessThanOrEqual(112);
    }

    // Verify all 4 seasons produce realistic seasonal ambient bands across a full calendar year
    const seenSeasons = new Set<string>();
    let cal = createInitialCareerCalendar();
    for (let step = 0; step < 4; step++) {
      seenSeasons.add(cal.season);
      const env = generateScenarioEnvironment({
        applianceId: 'carrier_24sca536_3ton',
        seedSource: 'career_calendar',
        calendar: cal,
        ticketId: `SEASON-${step}`
      });
      expect(env.season).toBe(cal.season);
      expect(env.ambientTempF).toBeGreaterThanOrEqual(50);
      expect(env.ambientTempF).toBeLessThanOrEqual(112);
      if (cal.season === 'summer') expect(env.ambientTempF).toBeGreaterThanOrEqual(82);
      if (cal.season === 'winter') expect(env.ambientTempF).toBeLessThanOrEqual(56);
      cal = advanceCareerCalendar(cal, 91);
    }
    expect(seenSeasons).toEqual(new Set(['spring', 'summer', 'fall', 'winter']));

    // Verify TUTORIAL_FIXED_ENVIRONMENTS lock every OB-01..04 & FRY-01..03 tutorial
    for (const tid of ['OB-01', 'OB-02', 'OB-03', 'OB-04']) {
      const fixed = TUTORIAL_FIXED_ENVIRONMENTS[tid];
      expect(fixed, `Missing fixed env for ${tid}`).toBeDefined();
      expect(fixed.seedSource).toBe('tutorial_fixed');
      expect(fixed.layoutPreset).toBe('open_patio');
      expect(() => ScenarioEnvironmentConfigSchema.parse(fixed)).not.toThrow();
      const resolved = generateScenarioEnvironment({
        applianceId: 'carrier_24sca536_3ton',
        seedSource: 'career_calendar',
        calendar: cal,
        ticketId: tid
      });
      expect(resolved).toEqual(fixed);
    }
    for (const tid of ['FRY-01', 'FRY-02', 'FRY-03']) {
      const fixed = TUTORIAL_FIXED_ENVIRONMENTS[tid];
      expect(fixed, `Missing fixed env for ${tid}`).toBeDefined();
      expect(fixed.seedSource).toBe('tutorial_fixed');
      expect(fixed.layoutPreset).toBe('wide_chain_cookline');
      expect(() => ScenarioEnvironmentConfigSchema.parse(fixed)).not.toThrow();
      const resolved = generateScenarioEnvironment({
        applianceId: PITCO_SG14_APPLIANCE_ID,
        seedSource: 'career_calendar',
        calendar: cal,
        ticketId: tid
      });
      expect(resolved).toEqual(fixed);
    }
  });

  it('stress-tests 32 deterministic seeds covering all 4 Yard presets and all 3 Kitchen presets within valid bounds', () => {
    const yardPresetsSeen = new Set<string>();
    const kitchenPresetsSeen = new Set<string>();

    for (let i = 0; i < 32; i++) {
      const yardSeed = `STRESS-YARD-SEED-${i * 37 + 11}`;
      const y1 = generateScenarioEnvironment({
        applianceId: 'carrier_24sca536_3ton',
        seedSource: 'sandbox_rng',
        seed: yardSeed
      });
      const y2 = generateScenarioEnvironment({
        applianceId: 'carrier_24sca536_3ton',
        seedSource: 'sandbox_rng',
        seed: yardSeed
      });
      expect(y1).toEqual(y2);
      expect(() => ScenarioEnvironmentConfigSchema.parse(y1)).not.toThrow();
      expect(YARD_LAYOUT_PRESETS).toContain(y1.layoutPreset);
      expect(y1.ambientTempF).toBeGreaterThanOrEqual(50);
      expect(y1.ambientTempF).toBeLessThanOrEqual(112);
      expect(Number.isFinite(y1.ambientTempF)).toBe(true);
      yardPresetsSeen.add(y1.layoutPreset);

      const kitchenSeed = `STRESS-KITCHEN-SEED-${i * 53 + 7}`;
      const k1 = generateScenarioEnvironment({
        applianceId: PITCO_SG14_APPLIANCE_ID,
        seedSource: 'sandbox_rng',
        seed: kitchenSeed
      });
      const k2 = generateScenarioEnvironment({
        applianceId: PITCO_SG14_APPLIANCE_ID,
        seedSource: 'sandbox_rng',
        seed: kitchenSeed
      });
      expect(k1).toEqual(k2);
      expect(() => ScenarioEnvironmentConfigSchema.parse(k1)).not.toThrow();
      expect(KITCHEN_LAYOUT_PRESETS).toContain(k1.layoutPreset);
      expect(k1.ambientTempF).toBeGreaterThanOrEqual(74);
      expect(k1.ambientTempF).toBeLessThanOrEqual(104);
      expect(Number.isFinite(k1.ambientTempF)).toBe(true);
      kitchenPresetsSeen.add(k1.layoutPreset);
    }

    expect(yardPresetsSeen).toEqual(new Set(YARD_LAYOUT_PRESETS));
    expect(kitchenPresetsSeen).toEqual(new Set(KITCHEN_LAYOUT_PRESETS));
  });
});
