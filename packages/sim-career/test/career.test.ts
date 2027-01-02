import { describe, expect, it } from 'vitest';
import {
  CareerCalendarStateSchema,
  CareerProfile,
  PITCO_SG14_APPLIANCE_ID,
  ScenarioEnvironmentConfigSchema,
  UsCityProfileSchema,
  UsDistrictDefSchema
} from '@hvac/schema';
import {
  advanceCareerCalendar,
  applyInvoiceToProfile,
  buyTool,
  calculateJobInvoice,
  canRelocateToCity,
  CLIMATE_REGION_PROFILES,
  createFollowUpResumeTicket,
  createFollowUpTicketRecord,
  createInitialCareerCalendar,
  createInitialCareerProfile,
  createNewFsrsCard,
  DEFAULT_CAREER_CITY_ID,
  DEFAULT_CLIMATE_REGION_ID,
  ensureActiveDayCalls,
  equipTool,
  formatCalendarDate,
  formatDateIsoLabel,
  fsrsRetrievability,
  generateDailyChallengeTicket,
  generateDailyDispatchCalls,
  generateJobsiteVariation,
  generateScenarioEnvironment,
  getCitiesInDistrict,
  getClimateRegionProfile,
  getDailySeedForDate,
  getRankProgress,
  getReadyFollowUpCount,
  getUsCityById,
  getUsDistrictById,
  getWeatherSurgeInfo,
  hydrateLegacyCareerProfile,
  isDateLabelConsistentWithSeason,
  isFollowUpReady,
  KITCHEN_LAYOUT_PRESETS,
  meetsRankRequirement,
  mulberry32,
  pickWeightedCarrierFault,
  pickWeightedWalkinFault,
  purchaseTool,
  rankFromXp,
  relocateCareerCity,
  resolveActiveToolPerks,
  reviewFsrsCard,
  rollDailyCityWeather,
  runWorkspaceIntegrityCheck,
  scheduleCallbacksFromManifest,
  seasonFromDateIso,
  seasonFromDayOfYear,
  seasonFromMonth,
  selectPostJobQuizItems,
  selectStartingCareerCity,
  TUTORIAL_FIXED_ENVIRONMENTS,
  US_CITIES,
  US_CLIMATE_DISTRICTS,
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

describe('Legacy Career Profile Hydration & Migration', () => {
  const sampleTools = [
    { id: 'bag_canvas_tote', name: 'Tote', brand: 'Gen', tier: 'baseline' as const, category: 'bag' as const, priceUsd: 0, zeroLockoutBaselineId: 'bag_canvas_tote', speedMultiplier: 1, summary: 's', capabilities: {} },
    { id: 'meter_klein_mm325', name: 'Klein MM325', brand: 'Klein', tier: 'baseline' as const, category: 'meter' as const, priceUsd: 0, zeroLockoutBaselineId: 'meter_klein_mm325', speedMultiplier: 1, summary: 's', capabilities: {} },
    { id: 'meter_fluke_117', name: 'Fluke 117', brand: 'Fluke', tier: 'pro' as const, category: 'meter' as const, priceUsd: 249, zeroLockoutBaselineId: 'meter_klein_mm325', speedMultiplier: 1.4, summary: 's', capabilities: {} },
    { id: 'driver_manual_5_16', name: 'Manual Driver', brand: 'Klein', tier: 'baseline' as const, category: 'driver' as const, priceUsd: 0, zeroLockoutBaselineId: 'driver_manual_5_16', speedMultiplier: 1, summary: 's', capabilities: {} },
    { id: 'leak_big_blu', name: 'Big Blu', brand: 'RefTech', tier: 'baseline' as const, category: 'leak_detector' as const, priceUsd: 0, zeroLockoutBaselineId: 'leak_big_blu', speedMultiplier: 1, summary: 's', capabilities: {} }
  ];

  it('migrates a pre-v0.10 legacy profile preserving progression while backfilling calendar, Pitco SKUs, and baseline tools', () => {
    const legacyRaw = {
      techName: 'Veteran Tech',
      level: 7,
      xp: 1620,
      rank: 'Field Technician' as unknown as CareerProfile['rank'],
      cashUsd: 845,
      trustScore: 93,
      inGameDay: 14,
      completedTicketIds: ['OB-01', 'OB-02', 'OB-03', 'OB-04'],
      onboardingComplete: true,
      ownedToolIds: ['meter_fluke_117'],
      equippedToolsByCategory: { meter: 'meter_fluke_117' },
      vanStock: [
        { partSku: 'cap_dual_45_5', name: '45/5 Cap', costUsd: 18, quantity: 0 },
        { partSku: 'contactor_1p_30a', name: 'Contactor', costUsd: 22, quantity: 7 }
      ],
      dailyCompletedDates: ['2026-12-20'],
      fsrsCards: {
        q1: { difficulty: 4.5, stabilityDays: 12, lastReviewedIso: '2026-12-20T00:00:00Z', reps: 3, lapses: 0 }
      }
    };

    const migrated = hydrateLegacyCareerProfile(legacyRaw, sampleTools);

    // Preserves all progression fields
    expect(migrated.techName).toBe('Veteran Tech');
    expect(migrated.level).toBe(7);
    expect(migrated.xp).toBe(1620);
    expect(migrated.rank).toBe('Journeyman');
    expect(migrated.cashUsd).toBe(845);
    expect(migrated.trustScore).toBe(93);
    expect(migrated.completedTicketIds).toEqual(['OB-01', 'OB-02', 'OB-03', 'OB-04']);
    expect(migrated.onboardingComplete).toBe(true);
    expect(migrated.dailyCompletedDates).toEqual(['2026-12-20']);
    expect(migrated.fsrsCards.q1?.reps).toBe(3);

    // Backfills calendar deterministically from inGameDay === 14 (Jun 15 + 13 days = Jun 28)
    expect(migrated.inGameDay).toBe(14);
    expect(migrated.calendar).toBeDefined();
    expect(() => CareerCalendarStateSchema.parse(migrated.calendar)).not.toThrow();
    expect(migrated.calendar!.inGameDay).toBe(14);
    expect(migrated.calendar!.dateLabel).toBe('Jun 28');
    expect(migrated.calendar!.season).toBe('summer');

    // Preserves owned upgrades & backfills missing baseline tools without overwriting equipped upgrades
    expect(migrated.ownedToolIds).toContain('meter_fluke_117');
    expect(migrated.ownedToolIds).toContain('bag_canvas_tote');
    expect(migrated.ownedToolIds).toContain('meter_klein_mm325');
    expect(migrated.ownedToolIds).toContain('driver_manual_5_16');
    expect(migrated.ownedToolIds).toContain('leak_big_blu');
    expect(migrated.equippedToolsByCategory.meter).toBe('meter_fluke_117');
    expect(migrated.equippedToolsByCategory.bag).toBe('bag_canvas_tote');
    expect(migrated.equippedToolsByCategory.driver).toBe('driver_manual_5_16');

    // Preserves existing van stock quantities (including 0) and appends missing Carrier & all 5 Pitco SKUs
    const stockBySku = new Map(migrated.vanStock.map((s) => [s.partSku, s]));
    expect(stockBySku.get('cap_dual_45_5')?.quantity).toBe(0);
    expect(stockBySku.get('contactor_1p_30a')?.quantity).toBe(7);
    for (const pitcoSku of [
      'pitco_thermopile_60125501',
      'pitco_hilimit_pp10084',
      'pitco_tstat_p5047588',
      'pitco_gas_valve_7000mvrlc',
      'pitco_drain_switch'
    ]) {
      expect(stockBySku.has(pitcoSku), `Missing Pitco SKU ${pitcoSku}`).toBe(true);
      expect(stockBySku.get(pitcoSku)!.quantity).toBeGreaterThan(0);
    }

    // Normalizes missing maps/arrays cleanly
    expect(migrated.pendingCallbacks).toEqual([]);
    expect(migrated.epaLeakLogs).toEqual([]);
    expect(migrated.toolBatteryPct).toEqual({});
    expect(migrated.toolJobsSinceCal).toEqual({});
  });

  it('handles null, undefined, and partially corrupted calendar records without throwing', () => {
    const fromNull = hydrateLegacyCareerProfile(null, sampleTools);
    expect(fromNull.inGameDay).toBe(1);
    expect(fromNull.calendar?.dateLabel).toBe('Jun 15');

    const fromPartialCal = hydrateLegacyCareerProfile(
      {
        inGameDay: 5,
        calendar: { year: 2026 } as unknown as CareerProfile['calendar']
      },
      sampleTools
    );
    expect(fromPartialCal.inGameDay).toBe(5);
    expect(fromPartialCal.calendar?.dateLabel).toBe('Jun 19');
    expect(fromPartialCal.calendar?.season).toBe('summer');
  });

  it('migrates a pre-v0.11.0 save (xp 680, cash 1140, Day 9, OB-01..03) and resets cleanly to Day 1 Jun 15', () => {
    const preV011Raw = {
      techName: 'Mid-Career Apprentice',
      xp: 680,
      cashUsd: 1140,
      inGameDay: 9,
      completedTicketIds: ['OB-01', 'OB-02', 'OB-03'],
      vanStock: [
        { partSku: 'cap_dual_45_5', name: '45/5 Cap', costUsd: 18, quantity: 4 },
        { partSku: 'fuse_atc_3a', name: '3A Fuse', costUsd: 6, quantity: 2 }
      ]
      // Intentionally omits calendar, Pitco van stock SKUs, Pitco tickets, pendingCallbacks, epaLeakLogs, fsrsCards, dailyCompletedDates
    };

    const migrated = hydrateLegacyCareerProfile(preV011Raw, sampleTools);
    expect(migrated.xp).toBe(680);
    expect(migrated.cashUsd).toBe(1140);
    expect(migrated.completedTicketIds).toEqual(['OB-01', 'OB-02', 'OB-03']);
    expect(migrated.onboardingComplete).toBe(false);

    expect(migrated.calendar).toBeDefined();
    expect(() => CareerCalendarStateSchema.parse(migrated.calendar)).not.toThrow();
    expect(migrated.inGameDay).toBe(9);
    expect(migrated.calendar!.inGameDay).toBe(9);
    expect(migrated.calendar!.dateLabel).toBe('Jun 23');
    expect(migrated.calendar!.season).toBe('summer');

    const stockBySku = new Map(migrated.vanStock.map((s) => [s.partSku, s]));
    expect(stockBySku.get('cap_dual_45_5')?.quantity).toBe(4);
    expect(stockBySku.get('fuse_atc_3a')?.quantity).toBe(2);
    for (const pitcoSku of [
      'pitco_thermopile_60125501',
      'pitco_hilimit_pp10084',
      'pitco_tstat_p5047588',
      'pitco_gas_valve_7000mvrlc',
      'pitco_drain_switch'
    ]) {
      expect(stockBySku.get(pitcoSku)?.quantity, `Expected seeded ${pitcoSku}`).toBeGreaterThan(0);
    }

    for (const tool of sampleTools.filter((t) => t.tier === 'baseline')) {
      expect(migrated.ownedToolIds).toContain(tool.id);
      expect(migrated.equippedToolsByCategory[tool.category]).toBe(tool.id);
    }

    // Reset All Progress produces Day 1 Jun 15 with empty dailyCompletedDates
    const reset = createInitialCareerProfile(sampleTools);
    expect(reset.xp).toBe(0);
    expect(reset.cashUsd).toBe(250);
    expect(reset.inGameDay).toBe(1);
    expect(reset.calendar?.dateLabel).toBe('Jun 15');
    expect(reset.calendar?.season).toBe('summer');
    expect(reset.dailyCompletedDates).toEqual([]);
    expect(reset.completedTicketIds).toEqual([]);
  });

  it('maintains consistent calendar seasons across 365+ consecutive calls and leap-year 2028 Feb 29', () => {
    const start = createInitialCareerCalendar();
    let cal = start;
    const seenSeasons = new Set<string>();
    const seenYears = new Set<number>();

    for (let day = 0; day < 400; day++) {
      expect(() => CareerCalendarStateSchema.parse(cal)).not.toThrow();
      seenSeasons.add(cal.season);
      seenYears.add(cal.year);
      if (cal.month === 12 || cal.month === 1 || cal.month === 2) {
        expect(cal.season).toBe('winter');
      } else if (cal.month >= 3 && cal.month <= 5) {
        expect(cal.season).toBe('spring');
      } else if (cal.month >= 6 && cal.month <= 8) {
        expect(cal.season).toBe('summer');
      } else {
        expect(cal.season).toBe('fall');
      }
      cal = advanceCareerCalendar(cal, 1);
    }

    expect(seenSeasons).toEqual(new Set(['spring', 'summer', 'fall', 'winter']));
    expect(seenYears.has(2026)).toBe(true);
    expect(seenYears.has(2027)).toBe(true);
    expect(cal.inGameDay).toBe(401);

    // Explicit leap-year 2028 boundary check: Feb 28 -> Feb 29 (winter) -> Mar 1 (spring)
    const feb28_2028 = advanceCareerCalendar(
      {
        year: 2028,
        dayOfYear: 59,
        inGameDay: 624,
        month: 2,
        dayOfMonth: 28,
        season: 'winter',
        dateLabel: 'Feb 28',
        regionId: DEFAULT_CLIMATE_REGION_ID
      },
      0
    );
    const feb29_2028 = advanceCareerCalendar(feb28_2028, 1);
    expect(feb29_2028.year).toBe(2028);
    expect(feb29_2028.month).toBe(2);
    expect(feb29_2028.dayOfMonth).toBe(29);
    expect(feb29_2028.dayOfYear).toBe(60);
    expect(feb29_2028.dateLabel).toBe('Feb 29');
    expect(feb29_2028.season).toBe('winter');
    expect(seasonFromDayOfYear(60, 2028)).toBe('winter');

    const mar1_2028 = advanceCareerCalendar(feb29_2028, 1);
    expect(mar1_2028.month).toBe(3);
    expect(mar1_2028.dayOfMonth).toBe(1);
    expect(mar1_2028.dayOfYear).toBe(61);
    expect(mar1_2028.season).toBe('spring');
    expect(seasonFromDayOfYear(61, 2028)).toBe('spring');
    expect(seasonFromDayOfYear(152, 2028)).toBe('spring'); // May 31, 2028
    expect(seasonFromDayOfYear(153, 2028)).toBe('summer'); // Jun 1, 2028
  });

  it('derives season strictly from month/dateIso across all 4 seasonal boundaries and leap day', () => {
    expect(seasonFromMonth(1)).toBe('winter');
    expect(seasonFromMonth(2)).toBe('winter');
    expect(seasonFromMonth(3)).toBe('spring');
    expect(seasonFromMonth(5)).toBe('spring');
    expect(seasonFromMonth(6)).toBe('summer');
    expect(seasonFromMonth(8)).toBe('summer');
    expect(seasonFromMonth(9)).toBe('fall');
    expect(seasonFromMonth(11)).toBe('fall');
    expect(seasonFromMonth(12)).toBe('winter');

    // Exact boundary transitions + leap day Feb 29
    expect(seasonFromDateIso('2026-02-28')).toBe('winter');
    expect(seasonFromDateIso('2026-03-01')).toBe('spring');
    expect(seasonFromDateIso('2026-05-31')).toBe('spring');
    expect(seasonFromDateIso('2026-06-01')).toBe('summer');
    expect(seasonFromDateIso('2026-08-31')).toBe('summer');
    expect(seasonFromDateIso('2026-09-01')).toBe('fall');
    expect(seasonFromDateIso('2026-11-30')).toBe('fall');
    expect(seasonFromDateIso('2026-12-01')).toBe('winter');
    expect(seasonFromDateIso('2028-02-29')).toBe('winter');
    expect(formatDateIsoLabel('2028-02-29')).toBe('Feb 29');
    expect(formatDateIsoLabel('2026-03-01')).toBe('Mar 1');
    expect(formatDateIsoLabel('2026-09-01')).toBe('Sep 1');
  });

  it('never pairs mismatched calendarDateLabel with season across Career, Daily, and Random/Sandbox calls', () => {
    // Regression guard for the "Jun 16 • Fall" bug
    const jun16Cal = advanceCareerCalendar(createInitialCareerCalendar(), 1);
    expect(jun16Cal.dateLabel).toBe('Jun 16');
    expect(jun16Cal.season).toBe('summer');

    // 1. Career calendar call on Jun 16 MUST stay Summer + Jun 16
    const careerEnv = generateScenarioEnvironment({
      applianceId: 'carrier_24sca536_3ton',
      seedSource: 'career_calendar',
      calendar: jun16Cal,
      ticketId: 'DISP-CAREER-JUN16'
    });
    expect(careerEnv.season).toBe('summer');
    expect(careerEnv.calendarDateLabel).toBe('Jun 16');
    expect(isDateLabelConsistentWithSeason(careerEnv.calendarDateLabel, careerEnv.season)).toBe(true);

    // 2. Daily calls across all 4 boundary dates + leap day ignore Jun 16 career calendar and match dateIso
    const dailyCases: Array<{ dateIso: string; expectedSeason: 'spring' | 'summer' | 'fall' | 'winter'; expectedLabel: string }> = [
      { dateIso: '2026-03-01', expectedSeason: 'spring', expectedLabel: 'Mar 1' },
      { dateIso: '2026-06-01', expectedSeason: 'summer', expectedLabel: 'Jun 1' },
      { dateIso: '2026-09-01', expectedSeason: 'fall', expectedLabel: 'Sep 1' },
      { dateIso: '2026-12-01', expectedSeason: 'winter', expectedLabel: 'Dec 1' },
      { dateIso: '2028-02-29', expectedSeason: 'winter', expectedLabel: 'Feb 29' }
    ];
    for (const c of dailyCases) {
      const env = generateScenarioEnvironment({
        applianceId: 'carrier_24sca536_3ton',
        seedSource: 'daily_date',
        dateIso: c.dateIso,
        calendar: jun16Cal
      });
      expect(env.season).toBe(c.expectedSeason);
      expect(env.calendarDateLabel).toBe(c.expectedLabel);
      expect(isDateLabelConsistentWithSeason(env.calendarDateLabel, env.season)).toBe(true);
    }

    // 3. Random/Sandbox calls (even when career calendar is passed) NEVER emit Jun 16 + Fall/Winter/Spring
    for (let i = 0; i < 32; i++) {
      const envAc = generateScenarioEnvironment({
        applianceId: 'carrier_24sca536_3ton',
        seedSource: 'sandbox_rng',
        seed: `RND-SYNC-AC-${i}`,
        calendar: jun16Cal
      });
      expect(envAc.calendarDateLabel).toBeDefined();
      expect(
        isDateLabelConsistentWithSeason(envAc.calendarDateLabel, envAc.season),
        `Mismatch on AC seed ${i}: ${envAc.calendarDateLabel} vs ${envAc.season}`
      ).toBe(true);

      const envFry = generateScenarioEnvironment({
        applianceId: PITCO_SG14_APPLIANCE_ID,
        seedSource: 'sandbox_rng',
        seed: `RND-SYNC-FRY-${i}`,
        calendar: jun16Cal
      });
      expect(envFry.calendarDateLabel).toBeDefined();
      expect(
        isDateLabelConsistentWithSeason(envFry.calendarDateLabel, envFry.season),
        `Mismatch on Fryer seed ${i}: ${envFry.calendarDateLabel} vs ${envFry.season}`
      ).toBe(true);
    }

    // 4. Explicit season override in Sandbox syncs calendarDateLabel to match the overridden season
    const fallOverride = generateScenarioEnvironment({
      applianceId: 'carrier_24sca536_3ton',
      seedSource: 'sandbox_rng',
      calendar: jun16Cal,
      overrides: { season: 'fall' }
    });
    expect(fallOverride.season).toBe('fall');
    expect(fallOverride.calendarDateLabel).not.toBe('Jun 16');
    expect(isDateLabelConsistentWithSeason(fallOverride.calendarDateLabel, 'fall')).toBe(true);
  });
});

describe('v0.13.0 Career Economy, XP Ranks, S/A/B/C Grading & Daily Dispatch + Follow-Ups', () => {
  it('enforces exact 4-tier XP rank thresholds and purchase rank gating', () => {
    expect(rankFromXp(0)).toBe('Apprentice');
    expect(rankFromXp(599)).toBe('Apprentice');
    expect(rankFromXp(600)).toBe('Journeyman');
    expect(rankFromXp(1799)).toBe('Journeyman');
    expect(rankFromXp(1800)).toBe('Lead Tech');
    expect(rankFromXp(3799)).toBe('Lead Tech');
    expect(rankFromXp(3800)).toBe('Master Tech');

    const p0 = getRankProgress(300);
    expect(p0.currentRank).toBe('Apprentice');
    expect(p0.nextRank).toBe('Journeyman');
    expect(p0.nextMinXp).toBe(600);
    expect(p0.progressPct).toBeCloseTo(50, 1);

    const pMax = getRankProgress(4500);
    expect(pMax.isMaxRank).toBe(true);
    expect(pMax.progressPct).toBe(100);

    expect(meetsRankRequirement(500, 'Journeyman')).toBe(false);
    expect(meetsRankRequirement(600, 'Journeyman')).toBe(true);

    const baseTool = {
      id: 'm0',
      name: 'Base',
      brand: 'K',
      tier: 'baseline' as const,
      category: 'meter' as const,
      priceUsd: 0,
      zeroLockoutBaselineId: 'm0',
      speedMultiplier: 1,
      summary: 's',
      capabilities: {}
    };
    const gatedTool = {
      id: 'm_pro',
      name: 'Pro',
      brand: 'F',
      tier: 'pro' as const,
      category: 'meter' as const,
      priceUsd: 200,
      requiredRank: 'Journeyman' as const,
      zeroLockoutBaselineId: 'm0',
      speedMultiplier: 1.5,
      summary: 's',
      capabilities: {}
    };
    const poorRank = { ...createInitialCareerProfile([baseTool]), cashUsd: 900, xp: 100 };
    expect(purchaseTool(poorRank, gatedTool)).toBeNull();
    const unlocked = purchaseTool({ ...poorRank, xp: 650 }, gatedTool);
    expect(unlocked).not.toBeNull();
    expect(unlocked!.ownedToolIds).toContain('m_pro');
    expect(unlocked!.equippedToolIds).toContain('m_pro');
  });

  it('computes S/A/B/C grades, First-Time Fix (+25%), and itemized Parts-Cannon wholesale deductions', () => {
    const ticket = {
      ticketId: 'T-GRADE',
      title: 'Weak Capacitor',
      careerTier: 1 as const,
      customerName: 'Oak St',
      siteType: 'residential_pad' as const,
      ambientTempF: 90,
      elevationFt: 0,
      applianceId: 'carrier_24sca536_3ton',
      activeFaultIds: ['ac_weak_cap_18'],
      customerComplaint: 'No cooling',
      basePayoutUsd: 100,
      epaLeakLogRequired: false
    };

    const cleanManifest = {
      ticketId: 'T-GRADE',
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
      beforePhotoTaken: true,
      vacuumMicronsFinal: 350,
      vacuumDecayPassed: true,
      epaLeakLogSubmitted: true,
      epaLeakLogRequired: false,
      condenserCleaned: false,
      leakRepaired: false,
      activeFaultIdsRemaining: [],
      wastedParts: [],
      safetyViolations: [],
      elapsedSec: 200,
      refrigerantAddedLbs: 0,
      nitrogenPurgedOnRepair: true,
      usedLoanerRecovery: false,
      chargeMethodViolation: false
    };

    const sInv = calculateJobInvoice(ticket, cleanManifest, 'apprentice', 1);
    expect(sInv.grade).toBe('S');
    expect(sInv.gradeMultiplier).toBe(1.25);
    expect(sInv.firstTimeFix).toBe(true);
    expect(sInv.firstTimeFixBonusUsd).toBe(25);
    expect(sInv.safetyBonusUsd).toBe(10);
    // (100 base + 25 FTF + 10 safety) * 1.25 = 169
    expect(sInv.totalPayoutUsd).toBe(169);
    // (80 base + 20 FTF) * 1.25 = 125
    expect(sInv.xpEarned).toBe(125);

    // Parts-cannon: swapping healthy contactor ($22) & fuse ($6) w/o photo/discharge forfeits FTF bonus,
    // drops craftsmanship to 70 (Grade B, 1.00x), and deducts $28 wholesale
    const cannonInv = calculateJobInvoice(
      ticket,
      {
        ...cleanManifest,
        beforePhotoTaken: false,
        capacitorDischargedBeforeTest: false,
        wastedParts: ['contactor_1p_30a', 'fuse_atc_3a']
      },
      'apprentice',
      1
    );
    expect(cannonInv.firstTimeFix).toBe(false);
    expect(cannonInv.firstTimeFixBonusUsd).toBe(0);
    expect(cannonInv.wastedPartItems).toHaveLength(2);
    expect(cannonInv.wastedPartsDeductionUsd).toBe(28);
    expect(cannonInv.safetyCraftScore).toBe(70);
    expect(cannonInv.grade).toBe('B');
    expect(cannonInv.totalPayoutUsd).toBe(72); // 100 * 1.0 - 28

    // Grade A (80–100, no safety violations, not FTF)
    const aInv = calculateJobInvoice(
      ticket,
      { ...cleanManifest, wastedParts: ['fuse_atc_3a'] },
      'apprentice',
      1
    );
    expect(aInv.grade).toBe('A');
    expect(aInv.gradeMultiplier).toBe(1.1);

    // Grade C (unresolved fault or safety violations)
    const cInv = calculateJobInvoice(
      ticket,
      {
        ...cleanManifest,
        activeFaultIdsRemaining: ['ac_weak_cap_18'],
        safetyViolations: ['Arc flash', 'Live shock']
      },
      'apprentice',
      1
    );
    expect(cInv.grade).toBe('C');
    expect(cInv.gradeMultiplier).toBe(0.85);
    expect(cInv.totalPayoutUsd).toBeLessThan(ticket.basePayoutUsd);
  });

  it('generates 3 calendar-synced daily calls and persists Return Visit Follow-Ups cleanly', () => {
    const cal = createInitialCareerCalendar();
    const acFaults = [
      {
        id: 'ac_pitted_contactor',
        title: 'Pitted Contactor',
        applianceId: 'carrier_24sca536_3ton',
        targetPartId: 'contactor_c25',
        severity: 'beginner' as const,
        category: 'electrical' as const,
        parameterMutations: {},
        visualCueId: 'cue',
        symptoms: ['Humming condenser'],
        rootCauseExplanation: 'Arc pitting',
        recommendedRepairAction: 'Replace contactor',
        requiredBaselineTools: ['meter' as const],
        linkedConceptIds: ['voltage_drop_switches'],
        compatibleSecondaryFaultIds: []
      }
    ];
    const fryFaults = [
      {
        id: 'pitco_weak_thermopile',
        title: 'Weak Thermopile',
        applianceId: PITCO_SG14_APPLIANCE_ID,
        targetPartId: 'THERMOPILE',
        severity: 'beginner' as const,
        category: 'combustion' as const,
        parameterMutations: {},
        visualCueId: 'cue',
        symptoms: ['Main burners drop out'],
        rootCauseExplanation: 'Low mV',
        recommendedRepairAction: 'Replace thermopile',
        requiredBaselineTools: ['meter' as const],
        linkedConceptIds: ['thermopile_oc_load'],
        compatibleSecondaryFaultIds: []
      }
    ];

    const calls = generateDailyDispatchCalls(acFaults, fryFaults, cal);
    expect(calls).toHaveLength(3);
    expect(calls[0].ticket.applianceId).toBe('carrier_24sca536_3ton');
    expect(calls[1].ticket.applianceId).toBe(PITCO_SG14_APPLIANCE_ID);
    expect(calls[2].specialtyToolId).toBeDefined();
    for (const c of calls) {
      expect(isDateLabelConsistentWithSeason(c.ticket.environment?.calendarDateLabel, c.ticket.environment!.season)).toBe(true);
    }

    const baseTool = {
      id: 'meter_klein_mm325',
      name: 'Starter Meter',
      brand: 'Klein',
      tier: 'baseline' as const,
      category: 'meter' as const,
      priceUsd: 0,
      zeroLockoutBaselineId: 'meter_klein_mm325',
      speedMultiplier: 1,
      summary: 's',
      capabilities: {}
    };
    const startProf = ensureActiveDayCalls(createInitialCareerProfile([baseTool]), acFaults, fryFaults);
    const specCall = startProf.activeDayCalls[2];
    const fuRecord = createFollowUpTicketRecord(specCall.ticket, startProf.calendar, 'Verified weak thermopile');
    const afterTrip = applyInvoiceToProfile(startProf, specCall.ticket, {
      ticketId: specCall.ticket.ticketId,
      basePayoutUsd: 45,
      speedBonusUsd: 0,
      precisionBonusUsd: 0,
      safetyBonusUsd: 0,
      wastedPartsDeductionUsd: 0,
      loanerFeesUsd: 0,
      epaFinesUsd: 0,
      totalPayoutUsd: 45,
      xpEarned: 50,
      trustDelta: 3,
      remainingFaults: [],
      integrityWarnings: [],
      integrityBlocked: false,
      integrityBlockReasons: [],
      scheduledCallback: null,
      grade: 'A',
      gradeMultiplier: 1.0,
      isReturnVisitDiagnostic: true,
      followUpRecord: fuRecord
    });

    expect(afterTrip.cashUsd).toBe(startProf.cashUsd + 45);
    expect(afterTrip.xp).toBe(50);
    expect(afterTrip.followUpTickets).toHaveLength(1);
    expect(afterTrip.activeDayCalls[2].status).toBe('follow_up_scheduled');
    expect(afterTrip.inGameDay).toBe(startProf.inGameDay); // Day stays open to finish other calls

    // Round-trip via hydrateLegacyCareerProfile (IndexedDB persistence safety)
    const rehydrated = hydrateLegacyCareerProfile(afterTrip, [baseTool]);
    expect(rehydrated.followUpTickets).toHaveLength(1);
    expect(rehydrated.followUpTickets[0].requiredSpecialtyToolId).toBe(fuRecord.requiredSpecialtyToolId);

    // Completing Follow-Up clears it and credits remaining payout + bonus XP
    const resumeTicket = createFollowUpResumeTicket(rehydrated.followUpTickets[0]);
    const finishInv = calculateJobInvoice(
      resumeTicket,
      {
        ticketId: resumeTicket.ticketId,
        applianceId: resumeTicket.applianceId,
        fastenersInstalled: 0,
        fastenersRequired: 0,
        panelsReinstalled: true,
        toolsLeftInUnit: [],
        jumpersLeftInUnit: [],
        maxSpadeResistanceOhm: 0.08,
        capacitorDischargedBeforeTest: true,
        liveDeadLiveCompleted: true,
        beforePhotoTaken: true,
        nfpa54SoapRequired: true,
        nfpa54SoapChecked: true,
        vacuumMicronsFinal: 0,
        vacuumDecayPassed: true,
        epaLeakLogSubmitted: false,
        epaLeakLogRequired: false,
        condenserCleaned: false,
        leakRepaired: false,
        activeFaultIdsRemaining: [],
        wastedParts: [],
        safetyViolations: [],
        elapsedSec: 180,
        refrigerantAddedLbs: 0,
        nitrogenPurgedOnRepair: true,
        usedLoanerRecovery: false,
        chargeMethodViolation: false
      },
      'apprentice',
      afterTrip.inGameDay
    );
    expect(finishInv.xpEarned).toBeGreaterThanOrEqual(55);
    const afterFinish = applyInvoiceToProfile(rehydrated, resumeTicket, finishInv);
    expect(afterFinish.followUpTickets).toHaveLength(0);
    expect(afterFinish.cashUsd).toBeGreaterThan(afterTrip.cashUsd + 100);
    expect(afterFinish.inGameDay).toBe(afterTrip.inGameDay + 1);
  });
});

describe('v0.13.1 Career Loop Pass 2 — buyTool, equipTool, Tool Perks & Follow-Up Unlocks', () => {
  const mkTool = (overrides: Partial<Parameters<typeof buyTool>[1]> & { id: string; category: Parameters<typeof buyTool>[1]['category'] }) => ({
    name: overrides.id,
    brand: 'FieldCraft',
    tier: 'mid' as const,
    priceUsd: 0,
    zeroLockoutBaselineId: overrides.id,
    speedMultiplier: 1,
    summary: 'test tool',
    capabilities: {},
    ...overrides
  });

  const baseDriver = mkTool({ id: 'driver_manual_5_16', category: 'driver', tier: 'baseline', priceUsd: 0, requiredRank: 'Apprentice' });
  const ratchetDriver = mkTool({ id: 'driver_ratchet_flip_bit', category: 'driver', priceUsd: 40, requiredRank: 'Apprentice' });
  const m12Driver = mkTool({ id: 'driver_milwaukee_m12', category: 'driver', tier: 'pro', priceUsd: 199, requiredRank: 'Journeyman' });
  const baseMeter = mkTool({ id: 'meter_klein_mm325', category: 'meter', tier: 'baseline', priceUsd: 0, requiredRank: 'Apprentice' });
  const sc680Meter = mkTool({ id: 'meter_fieldpiece_sc680', category: 'meter', tier: 'pro', priceUsd: 445, requiredRank: 'Lead Tech' });
  const manometer = mkTool({ id: 'manometer_dual_port_digital', category: 'manometer', priceUsd: 195, requiredRank: 'Journeyman' });
  const flir = mkTool({ id: 'thermal_flir_edge_pro', category: 'thermal', tier: 'pro', priceUsd: 799, requiredRank: 'Master Tech' });

  it('enforces cash, XP rank, duplicate guards, slot-exclusive equip, and starter swaps', () => {
    const profile = {
      ...createInitialCareerProfile([baseDriver, baseMeter]),
      cashUsd: 220,
      xp: 0
    };

    // Rank lock rejected cleanly
    const locked = buyTool(profile, m12Driver);
    expect(locked.ok).toBe(false);
    expect(locked.reason).toBe('rank_locked');
    expect(locked.profile.cashUsd).toBe(220);

    // Insufficient funds rejected cleanly
    const poor = buyTool({ ...profile, cashUsd: 20 }, ratchetDriver);
    expect(poor.ok).toBe(false);
    expect(poor.reason).toBe('insufficient_funds');

    // Valid purchase deducts cash & auto-equips slot
    const bought = buyTool(profile, ratchetDriver);
    expect(bought.ok).toBe(true);
    expect(bought.profile.cashUsd).toBe(180);
    expect(bought.profile.ownedToolIds).toContain('driver_ratchet_flip_bit');
    expect(bought.profile.equippedToolsByCategory.driver).toBe('driver_ratchet_flip_bit');

    // Duplicate purchase rejected
    const dup = buyTool(bought.profile, ratchetDriver);
    expect(dup.ok).toBe(false);
    expect(dup.reason).toBe('already_owned');
    expect(dup.profile.cashUsd).toBe(180);

    // Unowned equip rejected
    const badEquip = equipTool(bought.profile, m12Driver);
    expect(badEquip.ok).toBe(false);
    expect(badEquip.reason).toBe('not_owned');

    // Starter gear stays owned & swappable back anytime (1 active tool per slot)
    const swappedBack = equipTool(bought.profile, baseDriver);
    expect(swappedBack.ok).toBe(true);
    expect(swappedBack.profile.equippedToolsByCategory.driver).toBe('driver_manual_5_16');
    expect(swappedBack.profile.ownedToolIds).toContain('driver_ratchet_flip_bit');
    expect(swappedBack.profile.equippedToolIds.filter((id) => id.startsWith('driver_'))).toEqual(['driver_manual_5_16']);
  });

  it('unlocks saved specialty Follow-Ups immediately on buying required tool', () => {
    const base = {
      ...createInitialCareerProfile([baseDriver, baseMeter]),
      cashUsd: 500,
      xp: 700,
      followUpTickets: [
        createFollowUpTicketRecord(
          {
            ticketId: 'DAY1-SPEC',
            title: 'Manometer Calibration',
            careerTier: 2,
            customerName: 'Blue Oak Steakhouse',
            siteType: 'commercial_kitchen',
            ambientTempF: 84,
            elevationFt: 0,
            applianceId: PITCO_SG14_APPLIANCE_ID,
            activeFaultIds: ['pitco_weak_thermopile'],
            customerComplaint: 'Need 4.0" W.C. verification.',
            basePayoutUsd: 195,
            epaLeakLogRequired: false,
            requiredSpecialtyToolId: 'manometer_dual_port_digital',
            requiredSpecialtyToolName: 'Dual-Port Digital Manometer'
          },
          createInitialCareerCalendar(),
          'Weak thermopile verified.'
        )
      ]
    };

    expect(isFollowUpReady(base.followUpTickets[0], base.ownedToolIds)).toBe(false);
    expect(getReadyFollowUpCount(base)).toBe(0);

    const bought = buyTool(base, manometer);
    expect(bought.ok).toBe(true);
    expect(bought.unlockedFollowUpIds).toEqual(['FU-DAY1-SPEC']);
    expect(isFollowUpReady(bought.profile.followUpTickets[0], bought.profile.ownedToolIds)).toBe(true);
    expect(getReadyFollowUpCount(bought.profile)).toBe(1);
  });

  it('resolves exact live gameplay perk modifiers across all tool tiers', () => {
    const starter = resolveActiveToolPerks(['driver_manual_5_16', 'meter_klein_mm325', 'manifold_yj_42004'], {});
    expect(starter.screwExtractDurationSec).toBe(1.2);
    expect(starter.driverAudioCue).toBe('ratchet');
    expect(starter.meterBacklitLcd).toBe(false);
    expect(starter.meterInrushEnabled).toBe(false);
    expect(starter.meterWirelessHud).toBe(false);
    expect(starter.manifoldAutoShSc).toBe(false);
    expect(starter.manometerUnlocked).toBe(false);
    expect(starter.thermalCameraUnlocked).toBe(false);

    const ratchet = resolveActiveToolPerks(
      ['driver_ratchet_flip_bit'],
      { driver: 'driver_ratchet_flip_bit' }
    );
    expect(ratchet.screwExtractDurationSec).toBe(0.75);
    expect(ratchet.driverAudioCue).toBe('ratchet_fast');
    expect(ratchet.driverDockLabel).toBe('1: Ratchet');

    const pro = resolveActiveToolPerks(
      [
        m12Driver.id,
        sc680Meter.id,
        'manifold_fieldpiece_sm482v',
        manometer.id,
        flir.id
      ],
      {
        driver: m12Driver.id,
        meter: sc680Meter.id,
        manifold: 'manifold_fieldpiece_sm482v',
        manometer: manometer.id,
        thermal: flir.id
      }
    );
    expect(pro.screwExtractDurationSec).toBe(0.35);
    expect(pro.driverAudioCue).toBe('impact');
    expect(pro.driverDockLabel).toBe('1: M12 Hex');
    expect(pro.meterBacklitLcd).toBe(true);
    expect(pro.meterInrushEnabled).toBe(true);
    expect(pro.meterWirelessHud).toBe(true);
    expect(pro.manifoldAutoShSc).toBe(true);
    expect(pro.manometerUnlocked).toBe(true);
    expect(pro.thermalCameraUnlocked).toBe(true);
  });
});

describe('v0.14.0 Pass 1 — U.S. Climate Districts, Weather Surge & Relocation Rules', () => {
  const sampleCarrierFaults = [
    {
      id: 'ac_open_cap_bulged',
      title: 'Bulged Cap',
      applianceId: 'carrier_24sca536_3ton',
      targetPartId: 'cap_dual',
      severity: 'beginner' as const,
      category: 'electrical' as const,
      parameterMutations: {},
      visualCueId: 'cap',
      symptoms: ['No cooling.'],
      rootCauseExplanation: 'Cap failed.',
      recommendedRepairAction: 'Replace cap.',
      requiredBaselineTools: ['meter' as const],
      linkedConceptIds: ['cap'],
      compatibleSecondaryFaultIds: []
    },
    {
      id: 'ac_loose_spade',
      title: 'Loose Spade',
      applianceId: 'carrier_24sca536_3ton',
      targetPartId: 'contactor',
      severity: 'intermediate' as const,
      category: 'electrical' as const,
      parameterMutations: {},
      visualCueId: 'spade',
      symptoms: ['Intermittent cooling.'],
      rootCauseExplanation: 'Corroded spade.',
      recommendedRepairAction: 'Reseat spade.',
      requiredBaselineTools: ['meter' as const],
      linkedConceptIds: ['spade'],
      compatibleSecondaryFaultIds: []
    },
    {
      id: 'ac_dirty_condenser',
      title: 'Dirty Condenser',
      applianceId: 'carrier_24sca536_3ton',
      targetPartId: 'condenser',
      severity: 'beginner' as const,
      category: 'airflow' as const,
      parameterMutations: {},
      visualCueId: 'coil',
      symptoms: ['Hot discharge air.'],
      rootCauseExplanation: 'Blocked fins.',
      recommendedRepairAction: 'Wash coil.',
      requiredBaselineTools: ['manifold' as const],
      linkedConceptIds: ['coil'],
      compatibleSecondaryFaultIds: []
    }
  ];

  const samplePitcoFaults = [
    {
      id: 'pitco_weak_thermopile',
      title: 'Weak Thermopile',
      applianceId: PITCO_SG14_APPLIANCE_ID,
      targetPartId: 'THERMOPILE',
      severity: 'beginner' as const,
      category: 'combustion' as const,
      parameterMutations: {},
      visualCueId: 'tp',
      symptoms: ['Pilot drops out.'],
      rootCauseExplanation: 'Low mV.',
      recommendedRepairAction: 'Swap thermopile.',
      requiredBaselineTools: ['meter' as const],
      linkedConceptIds: ['mv'],
      compatibleSecondaryFaultIds: []
    }
  ];

  it('defines 6 valid color-coded U.S. districts and 18 unique NOAA/BLS cities (3 per district)', () => {
    expect(US_CLIMATE_DISTRICTS).toHaveLength(6);
    expect(US_CITIES).toHaveLength(18);

    const districtIds = new Set<string>();
    for (const d of US_CLIMATE_DISTRICTS) {
      expect(UsDistrictDefSchema.safeParse(d).success).toBe(true);
      expect(districtIds.has(d.id)).toBe(false);
      districtIds.add(d.id);
      expect(getCitiesInDistrict(d.id)).toHaveLength(3);
    }

    const cityIds = new Set<string>();
    for (const c of US_CITIES) {
      expect(UsCityProfileSchema.safeParse(c).success).toBe(true);
      expect(cityIds.has(c.id)).toBe(false);
      cityIds.add(c.id);
      expect(c.payMultiplier).toBeGreaterThanOrEqual(0.95);
      expect(c.payMultiplier).toBeLessThanOrEqual(1.30);
      expect(c.difficulty).toBeGreaterThanOrEqual(1);
      expect(c.difficulty).toBeLessThanOrEqual(5);
      expect(districtIds.has(c.districtId)).toBe(true);
      for (const season of ['spring', 'summer', 'fall', 'winter'] as const) {
        const sum = Object.values(c.weatherBySeason[season]).reduce((a, b) => a + (b ?? 0), 0);
        expect(sum).toBeGreaterThan(0.95);
      }
    }
  });

  it('applies regional fault weighting favoring desert caps in Phoenix vs corrosion in Miami', () => {
    const phoenix = getUsCityById('phoenix_az');
    const miami = getUsCityById('miami_fl');
    const rngPhx = mulberry32(42);
    const rngMia = mulberry32(42);

    let phxCaps = 0;
    let miaCaps = 0;
    let phxSpades = 0;
    let miaSpades = 0;

    for (let i = 0; i < 400; i++) {
      const pPick = pickWeightedCarrierFault(sampleCarrierFaults, phoenix, rngPhx);
      const mPick = pickWeightedCarrierFault(sampleCarrierFaults, miami, rngMia);
      if (pPick.id === 'ac_open_cap_bulged') phxCaps++;
      if (mPick.id === 'ac_open_cap_bulged') miaCaps++;
      if (pPick.id === 'ac_loose_spade') phxSpades++;
      if (mPick.id === 'ac_loose_spade') miaSpades++;
    }

    expect(phxCaps).toBeGreaterThan(miaCaps);
    expect(miaSpades).toBeGreaterThan(phxSpades);
  });

  it('computes deterministic daily weather surges and passes elevation/temp/pay into Carrier dispatch without altering Pitco', () => {
    expect(getWeatherSurgeInfo('clear').surgePct).toBe(0);
    expect(getWeatherSurgeInfo('rain').surgePct).toBe(15);
    expect(getWeatherSurgeInfo('dust_haze').surgePct).toBe(15);
    expect(getWeatherSurgeInfo('cold_snap').surgePct).toBe(20);
    expect(getWeatherSurgeInfo('heatwave').surgePct).toBe(25);
    expect(getWeatherSurgeInfo('snow').surgePct).toBe(25);

    const denver = getUsCityById('denver_co');
    const w1 = rollDailyCityWeather(denver, 'winter', 12, 2026);
    const w2 = rollDailyCityWeather(denver, 'winter', 12, 2026);
    expect(w1).toEqual(w2);

    const cal = { ...createInitialCareerCalendar('denver_co'), inGameDay: 12 };
    const calls = generateDailyDispatchCalls(sampleCarrierFaults, samplePitcoFaults, cal, 'denver_co', {
      inGameDay: 12,
      cityId: 'denver_co',
      season: cal.season,
      weather: 'snow',
      ambientTempF: 28,
      humidityPct: 70,
      surgePct: 25,
      surgeLabel: 'Snowstorm Surge +25%'
    });
    const acCall = calls[0];
    const fryCall = calls[1];
    expect(acCall.ticket.cityId).toBe('denver_co');
    expect(acCall.ticket.elevationFt).toBe(5280);
    expect(acCall.ticket.ambientTempF).toBe(28);
    expect(acCall.weatherSurgePct).toBe(25);
    expect(acCall.ticket.basePayoutUsd).toBeGreaterThan(130); // scaled by 1.16x BLS * 1.25x snow surge
    expect(fryCall.ticket.elevationFt).toBeGreaterThanOrEqual(0);
    expect(fryCall.weatherSurgePct).toBeUndefined();

    const invoice = calculateJobInvoice(
      acCall.ticket,
      {
        ticketId: acCall.ticket.ticketId,
        applianceId: acCall.ticket.applianceId,
        fastenersInstalled: 4,
        fastenersRequired: 4,
        panelsReinstalled: true,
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
      },
      'apprentice',
      12
    );
    expect(invoice.weatherSurgePct).toBe(25);
    expect(invoice.weatherSurgeBonusUsd).toBeGreaterThan(0);
    expect(invoice.regionalPayMultiplier).toBe(1.16);
  });

  it('enforces Apprentice / Journeyman / Lead Tech relocation gating cleanly and migrates legacy saves', () => {
    const base = createInitialCareerProfile([], 'atlanta_ga');
    expect(base.selectedCityId).toBe('atlanta_ga');

    // Apprentice locked to starting city
    const appCheck = canRelocateToCity(base, 'charlotte_nc');
    expect(appCheck.allowed).toBe(false);
    expect(appCheck.requiredRank).toBe('Journeyman');
    expect(relocateCareerCity(base, 'charlotte_nc').ok).toBe(false);

    // Journeyman: allowed same district (Charlotte) & Easy/Moderate nationwide (Portland), blocked from Hard out-of-district (Phoenix)
    const journeyman: CareerProfile = { ...base, xp: 650, rank: 'Journeyman' };
    expect(canRelocateToCity(journeyman, 'charlotte_nc').allowed).toBe(true);
    expect(canRelocateToCity(journeyman, 'portland_or').allowed).toBe(true);
    const jBlocked = canRelocateToCity(journeyman, 'phoenix_az');
    expect(jBlocked.allowed).toBe(false);
    expect(jBlocked.requiredRank).toBe('Lead Tech');
    expect(relocateCareerCity(journeyman, 'charlotte_nc').ok).toBe(true);

    // Lead Tech: full nationwide access including Extreme Phoenix
    const lead: CareerProfile = { ...base, xp: 1900, rank: 'Lead Tech' };
    expect(canRelocateToCity(lead, 'phoenix_az').allowed).toBe(true);
    const relocated = relocateCareerCity(lead, 'phoenix_az');
    expect(relocated.ok).toBe(true);
    expect(relocated.profile.selectedCityId).toBe('phoenix_az');
    expect(relocated.profile.activeWeather?.cityId).toBe('phoenix_az');

    // New Career starting city selection works for any city
    const startedInDenver = selectStartingCareerCity(base, 'denver_co');
    expect(startedInDenver.selectedCityId).toBe('denver_co');
    expect(startedInDenver.startingCityId).toBe('denver_co');

    // Legacy migration preserves cash/xp/tools and backfills DEFAULT_CAREER_CITY_ID + activeWeather
    const legacy = hydrateLegacyCareerProfile(
      { cashUsd: 880, xp: 450, completedTicketIds: ['OB-01'], ownedToolIds: ['driver_manual_5_16'] },
      []
    );
    expect(legacy.cashUsd).toBe(880);
    expect(legacy.xp).toBe(450);
    expect(legacy.completedTicketIds).toEqual(['OB-01']);
    expect(legacy.selectedCityId).toBe(DEFAULT_CAREER_CITY_ID);
    expect(legacy.activeWeather?.cityId).toBe(DEFAULT_CAREER_CITY_ID);
  });

  it('integrates climate-weighted Walk-In Cooler jobs across districts in Daily Dispatch', () => {
    const mkFault = (id: string, applianceId: string) => ({
      id,
      title: id,
      applianceId,
      targetPartId: 'part',
      severity: 'intermediate' as const,
      category: 'airflow' as const,
      parameterMutations: {},
      visualCueId: 'cue',
      symptoms: ['Box warming'],
      rootCauseExplanation: 'root',
      recommendedRepairAction: 'fix',
      requiredBaselineTools: ['meter' as const],
      linkedConceptIds: [],
      compatibleSecondaryFaultIds: []
    });
    const acFaults = [mkFault('ac_dirty_condenser', 'carrier_24sca536_3ton')];
    const pitcoFaults = [mkFault('pitco_weak_thermopile', PITCO_SG14_APPLIANCE_ID)];
    const wicFaults = [
      mkFault('wic_dirty_condenser', 'walkin_cooler_med_temp'),
      mkFault('wic_hpc_tripped', 'walkin_cooler_med_temp'),
      mkFault('wic_cond_fan_failed', 'walkin_cooler_med_temp'),
      mkFault('wic_evap_coil_iced', 'walkin_cooler_med_temp'),
      mkFault('wic_solenoid_coil_open', 'walkin_cooler_med_temp'),
      mkFault('wic_defrost_clock_dead', 'walkin_cooler_med_temp')
    ];

    const phx = getUsCityById('phoenix_az');
    const mia = getUsCityById('miami_fl');
    let phxHeatFaults = 0;
    let miaHumidFaults = 0;
    let s = 12345;
    const nextRng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 120; i++) {
      const fP = pickWeightedWalkinFault(wicFaults, phx, nextRng);
      if (fP.id === 'wic_dirty_condenser' || fP.id === 'wic_hpc_tripped' || fP.id === 'wic_cond_fan_failed') phxHeatFaults++;
      const fM = pickWeightedWalkinFault(wicFaults, mia, nextRng);
      if (fM.id === 'wic_evap_coil_iced' || fM.id === 'wic_solenoid_coil_open') miaHumidFaults++;
    }
    expect(phxHeatFaults).toBeGreaterThan(60);
    expect(miaHumidFaults).toBeGreaterThan(35);

    const cal = advanceCareerCalendar(createInitialCareerCalendar('phoenix_az'), 1); // Day 2 => specialty Walk-In
    const calls = generateDailyDispatchCalls(acFaults, pitcoFaults, cal, 'phoenix_az', undefined, 'WIC-TEST', wicFaults);
    expect(calls.length).toBe(4);
    const wicCall = calls[3];
    expect(wicCall.ticket.applianceId).toBe('walkin_cooler_med_temp');
    expect(['R-404A', 'R-448A', 'R-449A', 'R-134a']).toContain(wicCall.ticket.refrigerantOverride);
    expect(wicCall.ticket.requiredSpecialtyToolId).toBe('manifold_fieldpiece_sm482v');
    expect(wicCall.ticket.basePayoutUsd).toBeGreaterThanOrEqual(165);
  });
});
