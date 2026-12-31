import { describe, expect, it } from 'vitest';
import {
  ApplianceDefSchema,
  FaultSpecSchema,
  PITCO_PART_IDS,
  PITCO_SG14_APPLIANCE_ID,
  PITCO_TERMINAL_IDS,
  QuizItemSchema,
  ToolDefSchema
} from '@hvac/schema';
import {
  applyInvoiceToProfile,
  buildFastenerManifestCounts,
  calculateJobInvoice,
  createAssemblyState,
  createInitialCareerProfile,
  generateDailyChallengeTicket,
  generateSeededPitcoTicket,
  getRemovableFastenerGroups,
  reinstallFastener,
  reinstallPart,
  removeFastener,
  removePart,
  runWorkspaceIntegrityCheck,
  selectPostJobQuizItems,
  verifyZeroLockoutInvariant
} from '@hvac/sim-career';
import {
  APPLIANCE_CATALOG,
  CARRIER_24SCA536_DEF,
  FRYER_ONBOARDING_TICKETS,
  getShopCatalogTools,
  MISTAKE_LAB_TICKETS,
  ONBOARDING_TICKETS,
  PITCO_DISPATCH_TICKETS,
  PITCO_SANDBOX_TICKET,
  PITCO_SG14_DEF,
  PITCO_SG14_FAULTS,
  QUIZ_BANK,
  SPLIT_AC_FAULTS,
  TOOL_CATALOG
} from '../src/index.js';

describe('Catalog Zod Schema Validation & Zero-Lockout Invariant', () => {
  it('validates all appliances against ApplianceDefSchema', () => {
    for (const app of APPLIANCE_CATALOG) {
      expect(() => ApplianceDefSchema.parse(app)).not.toThrow();
    }
  });

  it('validates all faults against FaultSpecSchema', () => {
    for (const f of SPLIT_AC_FAULTS) {
      expect(() => FaultSpecSchema.parse(f)).not.toThrow();
    }
  });

  it('validates all tools against ToolDefSchema', () => {
    for (const t of TOOL_CATALOG) {
      expect(() => ToolDefSchema.parse(t)).not.toThrow();
    }
  });

  it('validates all quiz items against QuizItemSchema', () => {
    for (const q of QUIZ_BANK) {
      expect(() => QuizItemSchema.parse(q)).not.toThrow();
    }
  });

  it('proves the strict Zero-Lockout Invariant across every fault and tool upgrade', () => {
    const report = verifyZeroLockoutInvariant(TOOL_CATALOG, SPLIT_AC_FAULTS);
    expect(report.violations).toEqual([]);
    expect(report.valid).toBe(true);
  });

  it('contains all 4 onboarding tickets referencing valid faults and >= 3 linked quiz items', () => {
    const faultIds = new Set(SPLIT_AC_FAULTS.map((f) => f.id));
    expect(ONBOARDING_TICKETS).toHaveLength(4);
    for (const t of ONBOARDING_TICKETS) {
      for (const fid of t.activeFaultIds) {
        expect(faultIds.has(fid)).toBe(true);
      }
      const concepts = new Set(t.linkedConceptIds ?? []);
      const directMatches = QUIZ_BANK.filter((q) => concepts.has(q.conceptId));
      expect(directMatches.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('guarantees full remove/reinstall fastener round-trip for every removable assembly in APPLIANCE_CATALOG', () => {
    for (const app of APPLIANCE_CATALOG) {
      const groups = getRemovableFastenerGroups(app);
      expect(groups.length).toBeGreaterThan(0);

      for (const g of groups) {
        const state = createAssemblyState();

        // Removing the panel while fasteners remain installed MUST be blocked
        expect(removePart(app, state, g.partId).ok).toBe(false);

        // Remove all required fasteners one by one
        for (const sock of g.fastenerSocketNames) {
          expect(removeFastener(app, state, sock).ok).toBe(true);
        }

        // Now removing the panel succeeds
        expect(removePart(app, state, g.partId).ok).toBe(true);

        // Reinstalling a fastener while the owner panel is still removed MUST be blocked
        expect(reinstallFastener(app, state, g.fastenerSocketNames[0]).ok).toBe(false);

        // Workspace integrity check must block while panel & fasteners are off
        const midCounts = buildFastenerManifestCounts(app, state);
        expect(midCounts.panelsReinstalled).toBe(false);
        expect(midCounts.fastenersInstalled).toBe(midCounts.fastenersRequired - g.fastenerSocketNames.length);
        const blockedRes = runWorkspaceIntegrityCheck(
          {
            ticketId: `RT-${app.id}-${g.partId}`,
            applianceId: app.id,
            fastenersInstalled: midCounts.fastenersInstalled,
            fastenersRequired: midCounts.fastenersRequired,
            panelsReinstalled: midCounts.panelsReinstalled,
            toolsLeftInUnit: [],
            jumpersLeftInUnit: [],
            maxSpadeResistanceOhm: 0.05,
            capacitorDischargedBeforeTest: true,
            liveDeadLiveCompleted: true,
            vacuumMicronsFinal: 300,
            vacuumDecayPassed: true,
            epaLeakLogSubmitted: true,
            epaLeakLogRequired: false,
            condenserCleaned: true,
            leakRepaired: true,
            activeFaultIdsRemaining: [],
            wastedParts: [],
            safetyViolations: [],
            elapsedSec: 120,
            refrigerantAddedLbs: 0,
            nitrogenPurgedOnRepair: true,
            usedLoanerRecovery: false,
            chargeMethodViolation: false
          },
          'apprentice'
        );
        expect(blockedRes.blocked).toBe(true);

        // Reinstall panel -> reinstall every fastener -> verify clean zero-issue closeout
        expect(reinstallPart(app, state, g.partId).ok).toBe(true);
        for (const sock of g.fastenerSocketNames) {
          expect(reinstallFastener(app, state, sock).ok).toBe(true);
        }

        const doneCounts = buildFastenerManifestCounts(app, state);
        expect(doneCounts.panelsReinstalled).toBe(true);
        expect(doneCounts.fastenersInstalled).toBe(doneCounts.fastenersRequired);

        const cleanRes = runWorkspaceIntegrityCheck(
          {
            ticketId: `RT-${app.id}-${g.partId}`,
            applianceId: app.id,
            fastenersInstalled: doneCounts.fastenersInstalled,
            fastenersRequired: doneCounts.fastenersRequired,
            panelsReinstalled: doneCounts.panelsReinstalled,
            toolsLeftInUnit: [],
            jumpersLeftInUnit: [],
            maxSpadeResistanceOhm: 0.05,
            capacitorDischargedBeforeTest: true,
            liveDeadLiveCompleted: true,
            vacuumMicronsFinal: 300,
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
        expect(cleanRes.blocked).toBe(false);
        expect(cleanRes.blockReasons).toEqual([]);
        expect(cleanRes.warnings).toEqual([]);
      }
    }
  });

  it('audits all 12 Carrier 24SCA536 faults for realistic non-spoiler complaints and valid cross-references', () => {
    expect(SPLIT_AC_FAULTS).toHaveLength(12);
    const faultIds = new Set(SPLIT_AC_FAULTS.map((f) => f.id));
    const baselineCats = new Set(TOOL_CATALOG.filter((t) => t.tier === 'baseline').map((t) => t.category));

    const spoilerPatterns = [
      /\bac_[a-z_]+\b/i,
      /\b18\s*µf\b/i,
      /\b45\/0\b/i,
      /\b1\.8\s*ω\b/i,
      /\b2\.5\s*ω\b/i,
      /\b3a\s*atc\b/i,
      /\bschra?der\b/i,
      /\bfilter\s+drier\b/i,
      /\bhps\s+switch\b/i,
      /\bghost\s+voltage\b/i,
      /\binternal\s+(thermal\s+)?overload\b/i
    ];

    for (const f of SPLIT_AC_FAULTS) {
      expect(f.symptoms.length).toBeGreaterThan(0);
      const complaint = f.symptoms[0];
      expect(complaint.length).toBeGreaterThan(20);
      for (const rx of spoilerPatterns) {
        expect(complaint, `Fault ${f.id} complaint leaked spoiler ${rx}: "${complaint}"`).not.toMatch(rx);
      }
      for (const cat of f.requiredBaselineTools) {
        expect(baselineCats.has(cat), `Fault ${f.id} references non-baseline category ${cat}`).toBe(true);
      }
      for (const sec of f.compatibleSecondaryFaultIds) {
        expect(faultIds.has(sec), `Fault ${f.id} references unknown secondary fault ${sec}`).toBe(true);
      }
    }
  });

  it('audits OB-01..OB-04 strict post-call quiz relevance and OB-03 photo step placement', () => {
    for (const t of ONBOARDING_TICKETS) {
      const concepts = t.linkedConceptIds ?? [];
      expect(concepts.length).toBeGreaterThanOrEqual(3);
      const selected = selectPostJobQuizItems(QUIZ_BANK, concepts, 3);
      expect(selected).toHaveLength(3);
      const allowed = new Set(concepts);
      for (const q of selected) {
        expect(
          allowed.has(q.conceptId),
          `Ticket ${t.ticketId} selected off-topic quiz item ${q.id} (${q.conceptId})`
        ).toBe(true);
      }
    }

    const ob03 = ONBOARDING_TICKETS.find((t) => t.ticketId === 'OB-03')!;
    const photoIdx = ob03.onboardingSteps!.findIndex((s) => s.checkKey === 'wiring_photo_snapped');
    const repairIdx = ob03.onboardingSteps!.findIndex((s) => s.checkKey === 'faults_cleared');
    expect(photoIdx).toBeGreaterThanOrEqual(0);
    expect(repairIdx).toBeGreaterThan(photoIdx);
  });

  it('audits MISTAKE_LAB_TICKETS (LAB-01..LAB-04) zero-penalty invariants and daily challenge baseline safety', () => {
    expect(MISTAKE_LAB_TICKETS).toHaveLength(4);
    for (const lab of MISTAKE_LAB_TICKETS) {
      expect(lab.isMistakeLab).toBe(true);
      expect(lab.basePayoutUsd).toBe(0);
      expect(lab.onboardingSteps?.length ?? 0).toBeGreaterThanOrEqual(3);

      const inv = calculateJobInvoice(
        lab,
        {
          ticketId: lab.ticketId,
          applianceId: lab.applianceId,
          fastenersInstalled: 0,
          fastenersRequired: 8,
          panelsReinstalled: false,
          toolsLeftInUnit: ['meter_klein_mm325'],
          jumpersLeftInUnit: ['L1-T1'],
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
          elapsedSec: 60,
          refrigerantAddedLbs: 0,
          nitrogenPurgedOnRepair: false,
          usedLoanerRecovery: true,
          chargeMethodViolation: true
        },
        'master',
        1
      );
      expect(inv.totalPayoutUsd).toBe(0);
      expect(inv.epaFinesUsd).toBe(0);
      expect(inv.wastedPartsDeductionUsd).toBe(0);
      expect(inv.trustDelta).toBe(0);
      expect(inv.scheduledCallback).toBeNull();
    }

    const daily = generateDailyChallengeTicket(SPLIT_AC_FAULTS, '2026-12-25');
    expect(daily.activeFaultIds.length).toBeGreaterThanOrEqual(1);
    const fresh = createInitialCareerProfile(TOOL_CATALOG);
    expect(fresh.ownedToolIds.every((id) => TOOL_CATALOG.find((t) => t.id === id)?.tier === 'baseline')).toBe(true);
    const next = applyInvoiceToProfile(fresh, ONBOARDING_TICKETS[0], {
      ticketId: 'OB-01',
      basePayoutUsd: 110,
      speedBonusUsd: 0,
      precisionBonusUsd: 0,
      safetyBonusUsd: 0,
      wastedPartsDeductionUsd: 0,
      loanerFeesUsd: 0,
      epaFinesUsd: 0,
      totalPayoutUsd: 110,
      xpEarned: 120,
      trustDelta: 6,
      remainingFaults: [],
      integrityWarnings: [],
      integrityBlocked: false,
      integrityBlockReasons: [],
      scheduledCallback: null
    });
    expect(next.completedTicketIds).toEqual(['OB-01']);
    expect(next.cashUsd).toBe(360);
  });

  it('validates Pitco SG14 catalog contracts, exact sockets/wires, 8 non-spoiler faults, tickets, zero-lockout & hot_side_mv quizzes', () => {
    expect(APPLIANCE_CATALOG[0].id).toBe(CARRIER_24SCA536_DEF.id);
    expect(APPLIANCE_CATALOG.some((a) => a.id === PITCO_SG14_APPLIANCE_ID)).toBe(true);
    expect(() => ApplianceDefSchema.parse(PITCO_SG14_DEF)).not.toThrow();

    // Exact 6 OEM part IDs + SOCK_PART_*
    for (const pid of PITCO_PART_IDS) {
      const part = PITCO_SG14_DEF.parts.find((p) => p.id === pid);
      expect(part, `Missing Pitco part ${pid}`).toBeDefined();
      expect(part!.gltfSocketName).toBe(`SOCK_PART_${pid}`);
    }

    // Exact 9 terminal socket names
    const termSockets = PITCO_SG14_DEF.parts.flatMap((p) => p.terminals.map((t) => t.socketName));
    expect(termSockets.sort()).toEqual(
      [
        'SOCK_TERM_GAS_VALVE_TP',
        'SOCK_TERM_GAS_VALVE_TH_TP',
        'SOCK_TERM_GAS_VALVE_TH',
        'SOCK_TERM_HI_LIMIT_HL_1',
        'SOCK_TERM_HI_LIMIT_HL_2',
        'SOCK_TERM_TSTAT_TSTAT_1',
        'SOCK_TERM_TSTAT_TSTAT_2',
        'SOCK_TERM_DRAIN_DRAIN_1',
        'SOCK_TERM_DRAIN_DRAIN_2'
      ].sort()
    );
    const termNodes = PITCO_SG14_DEF.parts.flatMap((p) => p.terminals.map((t) => t.electricalNodeId));
    expect(termNodes.sort()).toEqual([...PITCO_TERMINAL_IDS].sort());

    // Exact 6 millivolt wire IDs
    expect(PITCO_SG14_DEF.wires.map((w) => w.id).sort()).toEqual(
      [
        'W_TP_VALVE_POS',
        'W_TP_VALVE_NEG',
        'W_TP_HL1',
        'W_HL2_DRAIN1',
        'W_DRAIN2_TSTAT1',
        'W_TSTAT2_TH'
      ].sort()
    );

    // Exact 8 Faults + Zod + Zero-Lockout + non-spoiler complaint audit
    const expectedFaultIds = [
      'pitco_weak_thermopile',
      'pitco_tripped_hi_limit',
      'pitco_welded_tstat',
      'pitco_open_tstat',
      'pitco_clogged_pilot',
      'pitco_corroded_spades',
      'pitco_open_drain_switch',
      'pitco_failed_gas_valve'
    ];
    expect(PITCO_SG14_FAULTS.map((f) => f.id)).toEqual(expectedFaultIds);
    for (const f of PITCO_SG14_FAULTS) {
      expect(() => FaultSpecSchema.parse(f)).not.toThrow();
      expect(f.symptoms[0].length).toBeGreaterThan(20);
      expect(f.symptoms[0]).not.toMatch(/thermopile|pp10084|p5047588|7000mvrlc|hi-?limit|interlock|spade/i);
      for (const cid of f.linkedConceptIds) {
        expect(QUIZ_BANK.some((q) => q.conceptId === cid)).toBe(true);
      }
    }
    const zeroLockout = verifyZeroLockoutInvariant(TOOL_CATALOG, [...SPLIT_AC_FAULTS, ...PITCO_SG14_FAULTS]);
    expect(zeroLockout.valid).toBe(true);
    expect(zeroLockout.violations).toEqual([]);

    // Sandbox & 3 dispatch tickets + seeded Pitco generator
    expect(PITCO_SANDBOX_TICKET.siteType).toBe('commercial_kitchen');
    expect(PITCO_SANDBOX_TICKET.applianceId).toBe(PITCO_SG14_APPLIANCE_ID);
    expect(PITCO_DISPATCH_TICKETS).toHaveLength(3);
    const faultIdSet = new Set(expectedFaultIds);
    for (const t of PITCO_DISPATCH_TICKETS) {
      expect(t.siteType).toBe('commercial_kitchen');
      expect(t.applianceId).toBe(PITCO_SG14_APPLIANCE_ID);
      for (const fid of t.activeFaultIds) expect(faultIdSet.has(fid)).toBe(true);
    }
    const seeded = generateSeededPitcoTicket(PITCO_SG14_FAULTS, 4242);
    expect(seeded.siteType).toBe('commercial_kitchen');
    expect(seeded.applianceId).toBe(PITCO_SG14_APPLIANCE_ID);
    expect(seeded.activeFaultIds.length).toBeGreaterThanOrEqual(1);

    // hot_side_mv quiz bank coverage
    const mvQuizzes = QUIZ_BANK.filter((q) => q.track === 'hot_side_mv');
    expect(mvQuizzes.length).toBeGreaterThanOrEqual(6);

    // Initial van stock carries all 5 Pitco spare SKUs
    const fresh = createInitialCareerProfile(TOOL_CATALOG);
    const skus = new Set(fresh.vanStock.map((s) => s.partSku));
    for (const sku of [
      'pitco_thermopile_60125501',
      'pitco_hilimit_pp10084',
      'pitco_tstat_p5047588',
      'pitco_gas_valve_7000mvrlc',
      'pitco_drain_switch'
    ]) {
      expect(skus.has(sku)).toBe(true);
    }
  });

  it('audits ALL 7 tutorial tickets (OB-01..04 & FRY-01..03) for strict quiz-to-ticket alignment, fixed environments & zero-lockout', () => {
    expect(FRYER_ONBOARDING_TICKETS).toHaveLength(3);
    expect(FRYER_ONBOARDING_TICKETS.map((t) => t.ticketId)).toEqual(['FRY-01', 'FRY-02', 'FRY-03']);

    const allFaultIds = new Set([...SPLIT_AC_FAULTS, ...PITCO_SG14_FAULTS].map((f) => f.id));
    const allTutorials = [...ONBOARDING_TICKETS, ...FRYER_ONBOARDING_TICKETS];

    for (const t of allTutorials) {
      expect(t.isOnboarding, `${t.ticketId} must be marked isOnboarding`).toBe(true);
      expect(t.environment?.seedSource, `${t.ticketId} must lock tutorial_fixed env`).toBe('tutorial_fixed');
      expect(t.onboardingSteps?.length ?? 0).toBeGreaterThanOrEqual(4);

      for (const fid of t.activeFaultIds) {
        expect(allFaultIds.has(fid), `${t.ticketId} references unknown fault ${fid}`).toBe(true);
      }

      const concepts = t.linkedConceptIds ?? [];
      expect(concepts.length, `${t.ticketId} needs >= 3 linkedConceptIds`).toBeGreaterThanOrEqual(3);
      const selected = selectPostJobQuizItems(QUIZ_BANK, concepts, 3);
      expect(selected, `${t.ticketId} must resolve 3 matching quiz items`).toHaveLength(3);
      const allowed = new Set(concepts);
      for (const q of selected) {
        expect(
          allowed.has(q.conceptId),
          `Tutorial ${t.ticketId} resolved off-topic quiz ${q.id} (${q.conceptId})`
        ).toBe(true);
      }
    }

    // Verify FRY-02 photo step comes before repair
    const fry02 = FRYER_ONBOARDING_TICKETS.find((t) => t.ticketId === 'FRY-02')!;
    const photoIdx = fry02.onboardingSteps!.findIndex((s) => s.checkKey === 'wiring_photo_snapped');
    const repairIdx = fry02.onboardingSteps!.findIndex((s) => s.checkKey === 'fry_fault_repaired');
    expect(photoIdx).toBeGreaterThanOrEqual(0);
    expect(repairIdx).toBeGreaterThan(photoIdx);

    // Zero-Lockout proof across the full multi-appliance fault registry
    const report = verifyZeroLockoutInvariant(TOOL_CATALOG, [...SPLIT_AC_FAULTS, ...PITCO_SG14_FAULTS]);
    expect(report.valid).toBe(true);
    expect(report.violations).toEqual([]);
  });

  it('validates the curated 12-tool v0.13.0 Tool Shop showcase across all 5 rarities and real-world pricing', () => {
    const showcase = getShopCatalogTools();
    expect(showcase).toHaveLength(12);
    const rarities = new Set(showcase.map((t) => t.rarity));
    expect(rarities).toEqual(new Set(['common', 'uncommon', 'rare', 'epic', 'legendary']));
    for (const tool of showcase) {
      expect(() => ToolDefSchema.parse(tool)).not.toThrow();
      expect(tool.requiredRank).toBeDefined();
      expect(tool.stats).toBeDefined();
      expect(tool.tradeBio && tool.tradeBio.length > 20).toBe(true);
    }
    expect(showcase.filter((t) => t.rarity === 'common').every((t) => t.priceUsd === 0 && t.tier === 'baseline')).toBe(true);
    expect(showcase.find((t) => t.id === 'driver_ratchet_flip_bit')?.priceUsd).toBe(40);
    expect(showcase.find((t) => t.id === 'manometer_dual_port_digital')?.priceUsd).toBe(195);
    expect(showcase.find((t) => t.id === 'manifold_fieldpiece_sm482v')?.priceUsd).toBe(950);
    expect(showcase.find((t) => t.id === 'thermal_flir_edge_pro')?.priceUsd).toBe(799);
  });
});
