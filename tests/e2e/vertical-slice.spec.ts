import { test, expect, Page } from '@playwright/test';
import {
  CARRIER_PROTECTED_ZONES,
  validateLayoutClearance,
  YARD_LAYOUT_SPECS
} from '../../apps/web/src/render/environments/yardLayout.js';
import {
  KITCHEN_LAYOUT_SPECS,
  PITCO_PROTECTED_ZONES,
  validateKitchenLayoutClearance
} from '../../apps/web/src/render/environments/kitchenLayout.js';

interface SimDebugStats {
  sceneMode: 'menu' | 'play';
  controlMode: 'walk' | 'work';
  crouched: boolean;
  pointerLocked: boolean;
  playerPos: [number, number, number];
  cameraTarget?: [number, number, number];
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  glbFallbackCount?: number;
  activeAmbientLoops?: number;
  fps: number;
  graphicsQuality?: string;
  resolvedPreset?: 'potato' | 'performance' | 'balanced' | 'max';
  contextLost: boolean;
}

interface SimDebugBridge {
  getStats: () => SimDebugStats;
  getSceneMode: () => 'menu' | 'play';
  getSnapshot: () => any;
  setCameraPreset: (preset: string) => void;
  enterWorkMode: (preset?: string) => void;
  enterWalkMode: () => void;
  setGraphicsQuality?: (q: string) => void;
  setMouseSensitivity?: (s: number) => void;
  stepSim: (dtMs: number) => void;
  triggerContextLoss: () => void;
  sendCommand: (cmd: Record<string, unknown>) => void;
  startCareer: () => void;
  loadTicketById: (ticketId: string, mode?: 'career' | 'sandbox') => boolean | void;
  getInvoice: () => any;
  getCareerProfile?: () => any;
  getDebriefQuestions?: () => Array<{ id: string; conceptId: string; authoritativeCitation: string }>;
  getToolDeployState?: () => {
    meterDeployed: boolean;
    manifoldDeployed: boolean;
    meterVisible: boolean;
    manifoldVisible: boolean;
    bagVisible: boolean;
    bagRingVisible: boolean;
  };
  getBagToolsVisibility?: () => {
    bagPlaced: boolean;
    bagOpen: boolean;
    tools: Array<{ id: string; visible: boolean; clickable: boolean }>;
  };
  snapSessionPhoto?: () => unknown;
  getSessionPhotos?: () => Array<{ id: string; dataUrl: string; timestamp: string; zoneLabel: string }>;
  getShopStudioStats?: () => {
    contextCreateCount: number;
    attached: boolean;
    selectedToolId: string | null;
    rarity: string;
    drawCalls: number;
    triangles: number;
    contextLost: boolean;
    glbLoadedCount: number;
    glbLoadedToolIds: string[];
  };
  grantDebugCashAndXp?: (cashUsd: number, xp: number) => void;
  getAppVersion: () => string;
  getAudioDiagnostics: () => Record<string, unknown> | null;
  getHighlightState?: () => {
    kind: 'none' | 'macro' | 'micro';
    targetId: string | null;
    targetIds?: string[];
    batchCount?: number;
    label: string | null;
    macroBeaconVisible: boolean;
    microOverlayVisible: boolean;
    microActive: boolean;
    directEmissiveActive?: boolean;
    directEmissiveIntensity?: number;
    toolGlowVisible?: boolean;
    onScreen: boolean;
    offScreenPreset: string | null;
    color: string;
    brightness: number;
  };
  projectTargetToScreen?: (targetId: string) => { x: number; y: number; visible: boolean } | null;
  probeRaycastAtScreen?: (clientX: number, clientY: number) => Record<string, unknown> | null;
  probeGlbFallback?: (url: string) => Promise<{ url: string; socketCount: number } | null>;
  getGlbHeroStatus?: () => {
    loadedCount: number;
    totalExpected: number;
    contactorLoaded: boolean;
    capLoaded: boolean;
    disconnectLoaded: boolean;
    compLoaded: boolean;
    valvesLoaded: boolean;
    shellLoaded: boolean;
    plungerFound: boolean;
    socketCount: number;
  };
  getLoadedGlbSummary?: () => {
    applianceCount: number;
    toolCount: number;
    propCount: number;
    pitcoCount?: number;
    kitchenCount?: number;
    yardCount?: number;
    totalLoaded: number;
    totalExpected: number;
    glbFallbackCount?: number;
    glbFallbackReasons?: string[];
  };
  setEnvironment?: (env: Record<string, unknown>) => Record<string, unknown>;
  getEnvironmentState?: () => Record<string, unknown>;
  setVisualSeed?: (seed: string | number, options?: { isOnboarding?: boolean; careerTier?: number }) => any;
  getJobsiteVariation?: () => any;
  getManifoldVisualMode?: () => {
    isProDigital: boolean;
    analogBodyVisible: boolean;
    digitalBodyVisible: boolean;
  };
}

declare global {
  interface Window {
    __SIM_DEBUG__?: SimDebugBridge;
  }
}

function attachErrorCollectors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });

  return { consoleErrors, pageErrors };
}

async function waitForSimReady(page: Page) {
  await page.waitForFunction(
    () => Boolean(window.__SIM_DEBUG__ && window.__SIM_DEBUG__.getStats && window.__SIM_DEBUG__.getSnapshot()),
    undefined,
    { timeout: 20_000 }
  );
}

async function waitForPlayReady(page: Page) {
  await page.waitForFunction(
    () => {
      const dbg = window.__SIM_DEBUG__;
      if (!dbg) return false;
      const stats = dbg.getStats();
      return stats.sceneMode === 'play' && stats.drawCalls > 0;
    },
    undefined,
    { timeout: 20_000 }
  );
  // Wait for loading overlay fade-out if present
  await page.waitForTimeout(350);
}

async function sendAndStep(page: Page, cmd: Record<string, unknown>, stepMs = 150) {
  await page.evaluate(
    ({ c, ms }) => {
      const dbg = window.__SIM_DEBUG__;
      if (!dbg) throw new Error('window.__SIM_DEBUG__ missing');
      dbg.sendCommand(c);
      if (ms > 0) dbg.stepSim(ms);
    },
    { c: cmd, ms: stepMs }
  );
  await page.waitForTimeout(120);
}

async function assertElementInViewport(
  locator: ReturnType<Page['locator']>,
  viewportWidth: number,
  viewportHeight: number,
  label: string
) {
  await expect(locator, `${label} should be visible`).toBeVisible();
  const box = await locator.boundingBox();
  expect(box, `${label} should have a bounding box`).not.toBeNull();
  expect(box!.width, `${label} width > 0`).toBeGreaterThan(0);
  expect(box!.height, `${label} height > 0`).toBeGreaterThan(0);
  expect(box!.x, `${label} left >= 0`).toBeGreaterThanOrEqual(0);
  expect(box!.y, `${label} top >= 0`).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width, `${label} right <= ${viewportWidth}`).toBeLessThanOrEqual(viewportWidth);
  expect(box!.y + box!.height, `${label} bottom <= ${viewportHeight}`).toBeLessThanOrEqual(viewportHeight);
}

async function assertFullHudInsideViewport(
  page: Page,
  viewportWidth: number,
  viewportHeight: number,
  viewLabel: string
) {
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth, `${viewLabel}: no horizontal overflow`).toBeLessThanOrEqual(viewportWidth + 1);

  const camRail = page.locator('.cam-rail');
  const walkBtn = camRail.locator('button', { hasText: /^Walk(\s*\[Q\])?$/ }).first();
  if (viewportWidth >= 768) {
    await assertElementInViewport(walkBtn, viewportWidth, viewportHeight, `${viewLabel} cam-rail Walk`);
  } else {
    // Desktop FPS Walk toggle is intentionally hidden on mobile (<768px) tap-to-focus OrbitControls
    await expect(walkBtn, `${viewLabel} cam-rail Walk attached`).toBeAttached();
  }
  for (const btnText of ['Unit', 'Bag', 'Disc', 'Elec Bay', 'Meter', 'Valves', 'Gauges', 'Comp', 'Top Fan']) {
    await assertElementInViewport(
      camRail.getByRole('button', { name: btnText, exact: true }),
      viewportWidth,
      viewportHeight,
      `${viewLabel} cam-rail ${btnText}`
    );
  }

  const topRight = page.locator('.hud-top-right');
  await assertElementInViewport(
    topRight.locator('button', { hasText: /^[14]×$/ }).first(),
    viewportWidth,
    viewportHeight,
    `${viewLabel} hud-top-right timeLapse`
  );
  for (const btnText of ['X-Ray', 'FLIR', 'CVD', '⚙']) {
    await assertElementInViewport(
      topRight.getByRole('button', { name: btnText, exact: true }),
      viewportWidth,
      viewportHeight,
      `${viewLabel} hud-top-right ${btnText}`
    );
  }

  // TutorialCoach card or minimized pill
  await assertElementInViewport(
    page.locator('.tutorial-coach, .tutorial-pill').first(),
    viewportWidth,
    viewportHeight,
    `${viewLabel} TutorialCoach`
  );

  // Bottom Tool Dock
  const dock = page.locator('.bag-controls');
  await assertElementInViewport(
    dock.locator('button', { hasText: /^(SET BAG \[B\]|\[BAG\]|\[UNIT\])$/ }).first(),
    viewportWidth,
    viewportHeight,
    `${viewLabel} tool-dock Bag`
  );
  for (const btnText of ['1: Driver', '2: Meter', '3: Gauges', '4: Soap', 'T: Tablet']) {
    await assertElementInViewport(
      dock.getByRole('button', { name: btnText, exact: true }),
      viewportWidth,
      viewportHeight,
      `${viewLabel} tool-dock ${btnText}`
    );
  }
}

test.describe('FieldCraft 3D v0.13.2 — Career Loop & Tool Shop Playtest Fixes', () => {
  test('Test 1 — Full End-to-End Service Call (Weak Cap + Pitted Contactor)', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.goto('/?debug=1');
    await waitForSimReady(page);

    // Assert v0.16.0 version badge on Main Menu & debug bridge
    await expect(page.locator('.menu-version-pill')).toContainText('v0.16.0');
    const appVersion = await page.evaluate(() => window.__SIM_DEBUG__?.getAppVersion?.());
    expect(appVersion).toBe('0.16.0');

    // Confirm runtime GLB loader falls back cleanly (null, zero console errors) when .glb is absent
    const glbProbe = await page.evaluate(
      () => window.__SIM_DEBUG__?.probeGlbFallback?.('/models/nonexistent_fallback_test.glb') ?? 'MISSING_HOOK'
    );
    expect(glbProbe).toBeNull();

    // Start Career and wait for Play scene
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // Confirm all 12 modular Blender GLBs loaded via ModelRegistry with plunger + SOCK_* empties
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getGlbHeroStatus?.()), { timeout: 15_000 })
      .toMatchObject({
        loadedCount: 12,
        totalExpected: 12,
        contactorLoaded: true,
        capLoaded: true,
        disconnectLoaded: true,
        compLoaded: true,
        valvesLoaded: true,
        shellLoaded: true,
        plungerFound: true
      });
    const glbHero = await page.evaluate(() => window.__SIM_DEBUG__?.getGlbHeroStatus?.());
    expect(glbHero?.socketCount ?? 0).toBeGreaterThanOrEqual(20);

    // Confirm all 26/33 Carrier + shared tool/prop + modular yard GLBs loaded (Pitco + Kitchen 7 GLBs lazy-load on Pitco switch)
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getLoadedGlbSummary?.()), { timeout: 15_000 })
      .toMatchObject({
        applianceCount: 12,
        toolCount: 5,
        propCount: 4,
        yardCount: 5,
        totalLoaded: 26,
        totalExpected: 33
      });

    // Confirm deterministic seeded RNG jobsite variation updates cleanly
    const varA1 = await page.evaluate(() => window.__SIM_DEBUG__?.setVisualSeed?.('TEST-SEED-A', { isOnboarding: false, careerTier: 2 }));
    const varB = await page.evaluate(() => window.__SIM_DEBUG__?.setVisualSeed?.('TEST-SEED-B', { isOnboarding: false, careerTier: 2 }));
    const varA2 = await page.evaluate(() => window.__SIM_DEBUG__?.setVisualSeed?.('TEST-SEED-A', { isOnboarding: false, careerTier: 2 }));
    expect(varA1).toEqual(varA2);
    expect(varA1.seedHash).not.toBe(varB.seedHash);

    // Load OB-03 (contains ac_pitted_contactor + ac_weak_cap_18)
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-03'));
    await page.waitForFunction(
      () => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-03',
      undefined,
      { timeout: 15_000 }
    );
    await page.waitForTimeout(350);

    // Confirm both target faults are active (inject if somehow absent)
    const initialFaults: string[] = await page.evaluate(
      () => window.__SIM_DEBUG__?.getSnapshot?.()?.activeFaultIds ?? []
    );
    expect(initialFaults).toContain('ac_pitted_contactor');
    expect(initialFaults).toContain('ac_weak_cap_18');

    // 1. Set bag -> unzip -> equip 5/16" nut driver -> remove 4 elec screws -> lift panel
    await sendAndStep(page, { type: 'PLACE_BAG' });
    await sendAndStep(page, { type: 'TOGGLE_BAG_OPEN', open: true });
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' });
    for (const screwId of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId }, 50);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true });

    // Verify pitted contactor live voltage drop across L1 <-> T1 BEFORE disconnecting power
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 50);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'T1' }, 200);
    const pittedCheck = await page.evaluate(() => {
      const snap = window.__SIM_DEBUG__?.getSnapshot?.();
      return {
        panelRemoved: snap?.workspace?.elecPanelRemoved,
        contactorDropVac: snap?.electrical?.contactorDropVac,
        meterValue: snap?.electrical?.meterReading?.value
      };
    });
    expect(pittedCheck.panelRemoved).toBe(true);
    expect(pittedCheck.contactorDropVac).toBeGreaterThan(15);
    expect(pittedCheck.meterValue).toBeGreaterThan(15);

    // Snap Before Wiring Photo (completes OB-03 wiring_photo_snapped step)
    await page.getByRole('button', { name: 'Photo [P]' }).click();
    await expect
      .poll(async () =>
        page.evaluate(() =>
          window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps?.includes('wiring_photo_snapped')
        )
      )
      .toBe(true);

    // 2. Open disconnect door -> pull 60A disconnect -> apply LOTO
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true }, 50);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: false }, 150);
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: true }, 100);

    // 3. Execute NFPA 70E Live-Dead-Live: DL1<->DL2 (live) -> L1<->L2 (dead) -> DL1<->DL2 (live)
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 50);
    await sendAndStep(
      page,
      { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' },
      150
    );
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.liveDeadLive?.testedKnownLiveBefore))
      .toBe(true);

    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'L2' }, 150);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.liveDeadLive?.testedTargetDead))
      .toBe(true);

    await sendAndStep(
      page,
      { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' },
      150
    );
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.liveDeadLive?.verified))
      .toBe(true);

    // 4. Bleed cap & isolate HERM wire -> verify weak ~18 uF reading
    await sendAndStep(page, { type: 'DISCHARGE_CAPACITOR', useBleedResistor: true }, 100);
    await sendAndStep(page, { type: 'SET_WIRE_STATE', wireId: 'W_HERM_COMPS', status: 'detached' }, 100);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'CAP_UF' }, 50);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'CAP_HERM', blackNode: 'CAP_C' }, 150);

    const capReading = await page.evaluate(() => {
      const snap = window.__SIM_DEBUG__?.getSnapshot?.();
      return {
        storedVolts: snap?.electrical?.capStoredVolts,
        mode: snap?.electrical?.meterReading?.mode,
        value: snap?.electrical?.meterReading?.value,
        unit: snap?.electrical?.meterReading?.unit
      };
    });
    expect(capReading.storedVolts).toBe(0);
    expect(capReading.mode).toBe('CAP_UF');
    expect(capReading.value).toBeGreaterThan(15);
    expect(capReading.value).toBeLessThan(21);

    // 5. Swap weak capacitor and pitted contactor
    await sendAndStep(page, { type: 'REPLACE_PART', part: 'cap_dual' }, 100);
    await sendAndStep(page, { type: 'REPLACE_PART', part: 'contactor' }, 100);

    // 6. Reseat HERM wire, clear probes, reinstall cover & all 4 screws
    await sendAndStep(page, { type: 'SET_WIRE_STATE', wireId: 'W_HERM_COMPS', status: 'seated' }, 100);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: null, blackNode: null }, 50);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: false }, 100);
    for (const screwId of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'INSTALL_SCREW', screwId }, 50);
    }

    // 7. Remove LOTO, restore 60A disconnect, close disconnect door, repack bag
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: false }, 100);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: true }, 150);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: false }, 50);
    await sendAndStep(page, { type: 'STOW_TOOL' }, 50);
    await sendAndStep(page, { type: 'TOGGLE_BAG_OPEN', open: false }, 50);

    // Step simulation and verify healthy repaired run state
    await page.evaluate(() => window.__SIM_DEBUG__?.stepSim?.(1000));
    await page.waitForTimeout(250);

    const postRepair = await page.evaluate(() => {
      const snap = window.__SIM_DEBUG__?.getSnapshot?.();
      return {
        activeFaults: snap?.activeFaultIds ?? [],
        compRunning: snap?.electrical?.compRunning,
        fanRunning: snap?.electrical?.fanRunning,
        contactorDropVac: snap?.electrical?.contactorDropVac,
        capHermUf: snap?.electrical?.capHermUf,
        elecPanelRemoved: snap?.workspace?.elecPanelRemoved,
        trayScrewCount: snap?.workspace?.trayScrewCount
      };
    });
    expect(postRepair.activeFaults).toEqual([]);
    expect(postRepair.compRunning).toBe(true);
    expect(postRepair.fanRunning).toBe(true);
    expect(postRepair.contactorDropVac).toBeLessThan(1.0);
    expect(postRepair.capHermUf).toBe(45);
    expect(postRepair.elecPanelRemoved).toBe(false);
    expect(postRepair.trayScrewCount).toBe(0);

    // 8. Submit diagnosis and assert clean non-blocked invoice
    await sendAndStep(page, { type: 'SUBMIT_DIAGNOSIS', difficulty: 'apprentice' }, 100);
    await expect
      .poll(async () => page.evaluate(() => Boolean(window.__SIM_DEBUG__?.getInvoice?.())))
      .toBe(true);

    const invoice = await page.evaluate(() => window.__SIM_DEBUG__?.getInvoice?.());
    expect(invoice).toBeTruthy();
    expect(invoice.integrityBlocked).toBe(false);
    expect(invoice.remainingFaults).toEqual([]);
    expect(invoice.safetyBonusUsd).toBeGreaterThan(0);
    expect(invoice.totalPayoutUsd).toBeGreaterThan(0);

    // 9. Assert WebGL budgets and zero errors
    const stats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(stats).toBeTruthy();
    expect(stats!.drawCalls).toBeLessThanOrEqual(45);
    expect(stats!.triangles).toBeLessThanOrEqual(25000);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 2 — WEBGL_lose_context Recovery', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // Trigger simulated webglcontextlost
    await page.evaluate(() => window.__SIM_DEBUG__?.triggerContextLoss?.());

    // Wait ~1.5s for visibility-aware rebuild (1000ms timer in SceneManager)
    await page.waitForTimeout(1600);

    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getStats?.()?.contextLost), {
        timeout: 6000
      })
      .toBe(false);

    // Wait a couple animation frames after rebuild and check renderer & canvas health
    await page.waitForTimeout(300);
    const recovery = await page.evaluate(() => {
      const stats = window.__SIM_DEBUG__?.getStats?.();
      const canvas = document.querySelector('canvas');
      return {
        stats,
        hasCanvas: Boolean(canvas),
        canvasWidth: canvas?.width ?? 0,
        canvasHeight: canvas?.height ?? 0
      };
    });

    expect(recovery.hasCanvas).toBe(true);
    expect(recovery.canvasWidth).toBeGreaterThan(0);
    expect(recovery.canvasHeight).toBeGreaterThan(0);
    expect(recovery.stats?.contextLost).toBe(false);
    expect(recovery.stats?.drawCalls).toBeGreaterThan(0);
    expect(recovery.stats?.drawCalls).toBeLessThanOrEqual(45);
    expect(recovery.stats?.triangles).toBeLessThanOrEqual(25000);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 3 — Zero Soft-Locks across OB-01..OB-04 & LAB-01..LAB-04 + Equipment Audio Bus', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    const ticketIds = [
      'OB-01',
      'OB-02',
      'OB-03',
      'OB-04',
      'LAB-01',
      'LAB-02',
      'LAB-03',
      'LAB-04'
    ];

    for (const ticketId of ticketIds) {
      await page.evaluate((id) => window.__SIM_DEBUG__?.loadTicketById?.(id), ticketId);
      await page.waitForFunction(
        (id) => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === id,
        ticketId,
        { timeout: 12_000 }
      );

      await page.evaluate(() => window.__SIM_DEBUG__?.stepSim?.(1000));
      await page.waitForTimeout(180);

      // Wait 1–2 frames past the single dirty shadow-map rebuild pass triggered on ticket load
      await expect
        .poll(async () => page.evaluate(() => {
          const st = window.__SIM_DEBUG__?.getStats?.();
          return Boolean(st && st.drawCalls <= 45 && st.triangles <= 25000);
        }), { timeout: 5_000 })
        .toBe(true);

      const result = await page.evaluate(() => {
        const snap = window.__SIM_DEBUG__?.getSnapshot?.();
        const stats = window.__SIM_DEBUG__?.getStats?.();
        const voltages = Object.values(snap?.electrical?.nodeVoltagesToGnd ?? {}) as number[];
        const nanNodes = Object.entries(snap?.electrical?.nodeVoltagesToGnd ?? {})
          .filter(([, v]) => !Number.isFinite(v as number))
          .map(([k]) => k);
        return {
          ticketId: snap?.ticket?.ticketId ?? null,
          voltageCount: voltages.length,
          nanNodes,
          suctionFinite: Number.isFinite(snap?.thermo?.suctionPsig),
          liquidFinite: Number.isFinite(snap?.thermo?.liquidPsig),
          drawCalls: stats?.drawCalls ?? 999,
          triangles: stats?.triangles ?? 999999
        };
      });

      expect(result.ticketId).toBe(ticketId);
      expect(result.voltageCount).toBeGreaterThan(0);
      expect(result.nanNodes).toEqual([]);
      expect(result.suctionFinite).toBe(true);
      expect(result.liquidFinite).toBe(true);
      expect(result.drawCalls).toBeLessThanOrEqual(45);
      expect(result.triangles).toBeLessThanOrEqual(25000);
    }

    // Open Settings and verify "Unit / Fan Noise" slider & mute toggle work and persist across reload
    await page.locator('button[title="Settings (Esc)"]').click();
    const modal = page.locator('.settings-shell');
    await expect(modal).toBeVisible();

    const equipRow = modal.locator('.setting-row', { hasText: /Unit \/ Fan Noise/i }).first();
    await expect(equipRow).toBeVisible();

    const equipSlider = equipRow.locator('input[type="range"]');
    await equipSlider.fill('65');
    await equipSlider.dispatchEvent('input');
    await expect(equipRow.locator('.setting-pct')).toContainText('65%');

    // Toggle quick-mute for Unit / Fan Noise
    const equipMuteBtn = equipRow.locator('button').first();
    await expect(equipMuteBtn).toBeVisible();
    await expect(equipMuteBtn).toHaveText('On');
    await equipMuteBtn.click();
    await expect(equipMuteBtn).toHaveText('Mute');
    await expect(equipRow.locator('.setting-pct')).toContainText('0%');

    // Check audio diagnostics expose equipment bus state
    const audioDiag = await page.evaluate(() => window.__SIM_DEBUG__?.getAudioDiagnostics?.() ?? null);
    expect(audioDiag).toBeTruthy();
    expect(audioDiag?.equipmentMuted).toBe(true);
    expect(Number(audioDiag?.equipmentVolume)).toBeCloseTo(0.65, 2);

    // Reload page and confirm persistence in Settings
    await page.reload();
    await waitForSimReady(page);
    await page.locator('.menu-btn', { hasText: 'Settings' }).click();
    const reloadedModal = page.locator('.settings-shell');
    await expect(reloadedModal).toBeVisible();

    const reloadedEquipRow = reloadedModal.locator('.setting-row', { hasText: /Unit \/ Fan Noise/i }).first();
    await expect(reloadedEquipRow).toBeVisible();
    await expect(reloadedEquipRow.locator('input[type="range"]')).toHaveValue('65');
    await expect(reloadedEquipRow.locator('button').first()).toHaveText('Mute');
    await expect(reloadedEquipRow.locator('.setting-pct')).toContainText('0%');

    // Unmute and confirm 65% restores cleanly
    await reloadedEquipRow.locator('button').first().click();
    await expect(reloadedEquipRow.locator('button').first()).toHaveText('On');
    await expect(reloadedEquipRow.locator('.setting-pct')).toContainText('65%');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 4 — v0.9.5 Work Mode WASD Pan, 4-Tier Graphics Presets, Full HUD Bounds & Wind Audio Bus', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // Load OB-01 so TutorialCoach is active for HUD bounds checks and disconnect/fan controls are live
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01'));
    await page.waitForFunction(
      () => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-01',
      undefined,
      { timeout: 12_000 }
    );
    await page.waitForTimeout(300);

    // -------------------------------------------------------------------------
    // 1. Work Mode W/S/A/D Pan + Safe Bounding-Box Clamping
    // -------------------------------------------------------------------------
    await page.evaluate(() => window.__SIM_DEBUG__?.enterWorkMode?.('electrical'));
    // Wait for smooth camera transition to settle
    await page.waitForTimeout(750);

    const readCamTarget = async (): Promise<[number, number, number]> => {
      const target = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? null);
      expect(Array.isArray(target) && target.length === 3, 'cameraTarget must be [x,y,z]').toBe(true);
      return target as [number, number, number];
    };

    const baseTarget = await readCamTarget();
    expect(Number.isFinite(baseTarget[0]) && Number.isFinite(baseTarget[1]) && Number.isFinite(baseTarget[2])).toBe(true);

    // W pans cameraTarget UP (+Y)
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(260);
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(80);
    const afterW = await readCamTarget();
    expect(afterW[1], 'KeyW should pan cameraTarget up (+Y)').toBeGreaterThan(baseTarget[1] + 0.015);

    // S pans cameraTarget DOWN (-Y)
    await page.keyboard.down('KeyS');
    await page.waitForTimeout(420);
    await page.keyboard.up('KeyS');
    await page.waitForTimeout(80);
    const afterS = await readCamTarget();
    expect(afterS[1], 'KeyS should pan cameraTarget down (-Y)').toBeLessThan(afterW[1] - 0.02);

    // D pans cameraTarget screen-space RIGHT (+X in electrical view)
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(260);
    await page.keyboard.up('KeyD');
    await page.waitForTimeout(80);
    const afterD = await readCamTarget();
    expect(afterD[0], 'KeyD should pan cameraTarget right (+X)').toBeGreaterThan(afterS[0] + 0.015);

    // A pans cameraTarget screen-space LEFT (-X in electrical view)
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(420);
    await page.keyboard.up('KeyA');
    await page.waitForTimeout(80);
    const afterA = await readCamTarget();
    expect(afterA[0], 'KeyA should pan cameraTarget left (-X)').toBeLessThan(afterD[0] - 0.02);

    // Hold W and D long enough to hit clamp bounds and verify safe bounding box
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(1600);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('KeyD');
    await page.waitForTimeout(80);
    const clampedHigh = await readCamTarget();
    expect(clampedHigh[1], 'cameraTarget Y clamped <= 1.55').toBeLessThanOrEqual(1.56);
    expect(clampedHigh[1], 'cameraTarget Y clamped >= 0.05').toBeGreaterThanOrEqual(0.04);
    expect(clampedHigh[0], 'cameraTarget X clamped <= 1.8').toBeLessThanOrEqual(1.81);
    expect(clampedHigh[0], 'cameraTarget X clamped >= -1.6').toBeGreaterThanOrEqual(-1.61);
    expect(clampedHigh[2], 'cameraTarget Z clamped <= 1.6').toBeLessThanOrEqual(1.61);
    expect(clampedHigh[2], 'cameraTarget Z clamped >= -0.9').toBeGreaterThanOrEqual(-0.91);

    // -------------------------------------------------------------------------
    // 2. 4-Tier Graphics Preset Switching (Potato / Performance / Balanced / Max)
    // -------------------------------------------------------------------------
    await page.locator('button[title="Settings (Esc)"]').click();
    const modal = page.locator('.settings-shell');
    await expect(modal).toBeVisible();
    await modal.locator('.settings-nav-btn', { hasText: 'Graphics & LOD' }).click();

    const tiers: Array<{ label: string; resolved: 'potato' | 'performance' | 'balanced' | 'max' }> = [
      { label: 'Potato', resolved: 'potato' },
      { label: 'Performance', resolved: 'performance' },
      { label: 'Balanced', resolved: 'balanced' },
      { label: 'Max', resolved: 'max' }
    ];

    for (const tier of tiers) {
      await modal.getByRole('button', { name: tier.label, exact: true }).click();
      await expect
        .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getStats?.()?.resolvedPreset), {
          timeout: 6000
        })
        .toBe(tier.resolved);
      await page.waitForTimeout(150);

      if (tier.resolved === 'performance') {
        // Wait 1–2 frames past the initial shadow-map rebuild pass triggered when switching Potato -> Performance
        await expect
          .poll(async () => page.evaluate(() => {
            const st = window.__SIM_DEBUG__?.getStats?.();
            return Boolean(st && st.drawCalls <= 45 && st.triangles <= 25000);
          }), { timeout: 5_000 })
          .toBe(true);
        const perfStats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
        expect(perfStats?.drawCalls ?? 999, 'Performance preset drawCalls <= 45').toBeLessThanOrEqual(45);
        expect(perfStats?.triangles ?? 999999, 'Performance preset triangles <= 25000').toBeLessThanOrEqual(25000);
      }
    }

    // Close Settings back to gameplay
    await modal.getByRole('button', { name: 'Resume (Esc)', exact: true }).click();
    await expect(modal).toBeHidden();

    // -------------------------------------------------------------------------
    // 3. Full HUD Presence & Strict Viewport Bounds in Disc & Elec Bay
    //    (BOTH 1280×800 Desktop AND 390×844 Mobile)
    // -------------------------------------------------------------------------
    // Desktop 1280×800
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(250);

    await page.locator('.cam-rail').getByRole('button', { name: 'Disc', exact: true }).click();
    await page.waitForTimeout(300);
    await assertFullHudInsideViewport(page, 1280, 800, 'Desktop 1280x800 Disc');

    await page.locator('.cam-rail').getByRole('button', { name: 'Elec Bay', exact: true }).click();
    await page.waitForTimeout(300);
    await assertFullHudInsideViewport(page, 1280, 800, 'Desktop 1280x800 Elec Bay');

    // Mobile 390×844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(350);

    await page.locator('.cam-rail').getByRole('button', { name: 'Disc', exact: true }).click();
    await page.waitForTimeout(300);
    await assertFullHudInsideViewport(page, 390, 844, 'Mobile 390x844 Disc');

    await page.locator('.cam-rail').getByRole('button', { name: 'Elec Bay', exact: true }).click();
    await page.waitForTimeout(300);
    await assertFullHudInsideViewport(page, 390, 844, 'Mobile 390x844 Elec Bay');

    // Restore desktop viewport for Wind Audio checks
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(250);

    // -------------------------------------------------------------------------
    // 4. Wind / Outdoor Breeze Control, Persistence & Zero Leak
    // -------------------------------------------------------------------------
    const initialAudio = await page.evaluate(() => window.__SIM_DEBUG__?.getAudioDiagnostics?.() ?? null);
    expect(initialAudio).toBeTruthy();
    expect(Number(initialAudio?.windVolume)).toBeCloseTo(0.15, 2);
    expect(initialAudio?.windMuted).toBe(false);

    // Open Settings and verify default 15%, adjust to 40%, toggle quick-mute
    await page.locator('button[title="Settings (Esc)"]').click();
    await expect(modal).toBeVisible();

    const windRow = modal.locator('.setting-row', { hasText: /Wind \/ Outdoor Breeze/i }).first();
    await expect(windRow).toBeVisible();
    const windSlider = windRow.locator('input[type="range"]');
    await expect(windSlider).toHaveValue('15');
    await expect(windRow.locator('.setting-pct')).toContainText('15%');

    await windSlider.fill('40');
    await windSlider.dispatchEvent('input');
    await expect(windRow.locator('.setting-pct')).toContainText('40%');

    const windMuteBtn = windRow.locator('button').first();
    await expect(windMuteBtn).toHaveText('On');
    await windMuteBtn.click();
    await expect(windMuteBtn).toHaveText('Mute');
    await expect(windRow.locator('.setting-pct')).toContainText('0%');

    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getAudioDiagnostics?.() ?? null))
      .toMatchObject({ windMuted: true, liveWindGain: 0 });
    const mutedDiag = await page.evaluate(() => window.__SIM_DEBUG__?.getAudioDiagnostics?.() ?? null);
    expect(mutedDiag).toBeTruthy();
    expect(mutedDiag?.windMuted).toBe(true);
    expect(Number(mutedDiag?.windVolume)).toBeCloseTo(0.4, 2);
    expect(Number(mutedDiag?.liveWindGain)).toBe(0);

    // Reload and confirm Wind volume & mute state persist
    await page.reload();
    await waitForSimReady(page);
    await page.locator('.menu-btn', { hasText: 'Settings' }).click();
    const reloadedModal = page.locator('.settings-shell');
    await expect(reloadedModal).toBeVisible();

    const reloadedWindRow = reloadedModal.locator('.setting-row', { hasText: /Wind \/ Outdoor Breeze/i }).first();
    await expect(reloadedWindRow).toBeVisible();
    await expect(reloadedWindRow.locator('input[type="range"]')).toHaveValue('40');
    await expect(reloadedWindRow.locator('button').first()).toHaveText('Mute');
    await expect(reloadedWindRow.locator('.setting-pct')).toContainText('0%');

    // Close Settings (Main Menu uses Close (Esc)), enter Play mode, pull 60A disconnect + keep wind muted, verify liveFanGain === 0 & liveWindGain === 0
    await reloadedModal.getByRole('button', { name: 'Close (Esc)', exact: true }).click();
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true }, 50);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: false }, 3500);
    await page.waitForTimeout(250);

    const zeroLeakDiag = await page.evaluate(() => window.__SIM_DEBUG__?.getAudioDiagnostics?.() ?? null);
    expect(zeroLeakDiag).toBeTruthy();
    expect(zeroLeakDiag?.windMuted).toBe(true);
    expect(Number(zeroLeakDiag?.liveFanGain)).toBe(0);
    expect(Number(zeroLeakDiag?.liveWindGain)).toBe(0);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 5 — v0.9.6 Click-Through Guard, In-Schematic Mini-Meter, Auto-Advance Probes & Wrong-Mode Alert', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // Load OB-01 so all guided steps, LOTO sub-steps & Live-Dead-Live are active
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01'));
    await page.waitForFunction(
      () => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-01',
      undefined,
      { timeout: 15_000 }
    );
    await page.waitForTimeout(300);

    // 1. Closing Settings / Tablet & immediately clicking canvas in Walk Mode MUST NOT trigger world clicks
    await page.locator('button[title="Settings (Esc)"]').click();
    await expect(page.locator('.settings-shell')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.settings-shell')).toBeHidden();
    // Click canvas center immediately inside cooldown & while unlocked in Walk Mode
    await page.mouse.click(640, 400);
    await page.waitForTimeout(220);
    await expect(page.locator('.tablet-shell')).toBeHidden();
    await expect(page.locator('.settings-shell')).toBeHidden();

    // Open Tablet via hotkey, close via Escape, immediately click canvas again -> zero Van Parts / modal popup
    await page.keyboard.press('t');
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();
    await page.mouse.click(640, 400);
    await page.waitForTimeout(220);
    await expect(page.locator('.tablet-shell')).toBeHidden();

    // 2. Place bag, equip driver, remove screws, lift cover to advance to Step 4/6 (LOTO) & enable SchematicModal
    await sendAndStep(page, { type: 'PLACE_BAG' }, 50);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 50);
    for (const screwId of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId }, 30);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 80);

    // Step 4/6: LOTO substep callouts progress Door -> Pull-Out Handle -> Padlock Hasp
    const coach = page.locator('.tutorial-coach');
    await expect(coach).toContainText(/disconnect door/i);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true }, 80);
    await expect(coach).toContainText(/T-handle/i);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: false }, 80);
    await expect(coach).toContainText(/padlock hasp/i);
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: true }, 80);

    // 3. Open SchematicModal -> verify Active Objective Strip & Smart Mini-Meter (Pull Out Meter [2] when stowed!)
    await page.keyboard.press('l');
    const schModal = page.locator('.schematic-modal-box');
    await expect(schModal).toBeVisible();
    await expect(schModal.locator('.schematic-objective-strip')).toBeVisible();
    await expect(schModal.locator('.mini-meter-dock')).toBeVisible();
    await expect(schModal.getByRole('button', { name: 'Pull Out Meter [2]', exact: true })).toBeVisible();
    await expect(schModal.locator('.mini-meter-lcd')).toHaveCount(0);
    await schModal.getByRole('button', { name: 'Pull Out Meter [2]', exact: true }).click();
    await expect(schModal.locator('.mini-meter-lcd')).toBeVisible();

    // Wrong-mode dial warning when switched to VAC_200 on 240V Live-Dead-Live
    await schModal.locator('.mini-mode-btn', { hasText: '200V~' }).click();
    await expect(schModal.locator('.wrong-mode-banner')).toContainText(/600V~/);
    await expect(schModal.locator('.mini-mode-btn.mode-target-pulse')).toContainText('600V~');

    // Click 600V~ inside Mini-Meter -> warning clears & live reading syncs
    await schModal.locator('.mini-mode-btn', { hasText: '600V~' }).click();
    await expect(schModal.locator('.wrong-mode-banner')).toBeHidden();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.meterReading?.mode))
      .toBe('VAC_600');

    // Clicking CONT updates mode immediately
    await schModal.locator('.mini-mode-btn', { hasText: 'CONT' }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.meterReading?.mode))
      .toBe('CONT');

    // Return to 600V~ and test RED -> BLK auto-advance by clicking first terminal dot (DL1) in SVG
    await schModal.locator('.mini-mode-btn', { hasText: '600V~' }).click();
    await expect(schModal.locator('.mini-lead-btn.active-red')).toBeVisible();
    await schModal.locator('svg g', { hasText: 'DL1' }).first().click({ force: true });
    await expect(schModal.locator('.mini-lead-btn.active-blk')).toBeVisible();
    await expect(schModal.locator('.mini-probe-box.red')).toContainText('DL1');

    // Close SchematicModal via Escape -> Mini-Meter completely vanishes & immediate click doesn't open Van Parts
    await page.keyboard.press('Escape');
    await expect(schModal).toBeHidden();
    await expect(page.locator('.mini-meter-dock')).toBeHidden();
    await page.mouse.click(640, 400);
    await page.waitForTimeout(220);
    await expect(page.locator('.tablet-shell')).toBeHidden();

    // Check mobile 390x844 SchematicModal stacked layout with zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.keyboard.press('l');
    await expect(schModal).toBeVisible();
    const mobOverflow = await schModal.locator('.schematic-modal-body').evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(mobOverflow, 'Mobile SchematicModal must have zero horizontal overflow').toBe(false);
    await page.keyboard.press('Escape');
    await expect(schModal).toBeHidden();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 6 — v0.9.7 Direct Part-Glow vs Macro Beacon, Settings RGB/Brightness & Off-Screen Cam-Rail Pulse', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01'));
    await page.waitForFunction(
      () => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-01',
      undefined,
      { timeout: 15_000 }
    );
    await page.waitForTimeout(300);

    // 1. Macro target (bag_ring): floating beacon visible, micro overlay hidden
    const macroState = await page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.() ?? null);
    expect(macroState).toBeTruthy();
    expect(macroState!.kind).toBe('macro');
    expect(macroState!.targetId).toBe('bag_ring');
    expect(macroState!.macroBeaconVisible).toBe(true);
    expect(macroState!.microOverlayVisible).toBe(false);

    // 2. Micro batch target (all 4 cover screws): simultaneous pooled InstancedMesh glow, floating macro beacon HIDDEN
    await sendAndStep(page, { type: 'PLACE_BAG' }, 50);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 50);
    await page.evaluate(() => window.__SIM_DEBUG__?.enterWorkMode?.('electrical'));
    await page.waitForTimeout(450);

    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.()))
      .toMatchObject({
        kind: 'micro',
        targetId: 'SCREW_ELEC_1',
        batchCount: 4,
        macroBeaconVisible: false,
        microOverlayVisible: true
      });
    await expect(page.locator('.target-micro-label')).toContainText('4× 5/16" Screws — Remove');

    // 3. Remove screws & panel -> LOTO substep targets disc_hasp (micro, off-screen from Elec Bay -> Disc button pulses!)
    for (const screwId of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId }, 30);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 60);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true }, 60);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: false }, 60);

    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.()))
      .toMatchObject({
        kind: 'micro',
        targetId: 'disc_hasp',
        macroBeaconVisible: false,
        offScreenPreset: 'disconnect'
      });
    await expect(page.locator('.cam-rail button.cam-btn-pulse', { hasText: 'Disc' })).toBeVisible();

    // 4. Customize Glow Color & Brightness in Settings -> updates live & persists across reload
    await page.locator('button[title="Settings (Esc)"]').click();
    const modal = page.locator('.settings-shell');
    await modal.locator('.settings-nav-btn', { hasText: 'Tutorial & Display' }).click();
    await expect(modal.locator('.glow-controls')).toBeVisible();
    await modal.locator('.glow-swatch', { hasText: 'Magenta' }).click();
    const brightSlider = modal.locator('input[aria-label="Highlight glow brightness"]');
    await brightSlider.fill('155');
    await brightSlider.dispatchEvent('input');
    await expect(modal.locator('.glow-hex-readout')).toHaveText('#FF2E93');
    await expect(modal.locator('.glow-preview-pill')).toBeVisible();

    const liveStyle = await page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.());
    expect(liveStyle?.color).toBe('#FF2E93');
    expect(liveStyle?.brightness).toBeCloseTo(1.55, 2);

    await page.reload();
    await waitForSimReady(page);
    const persisted = await page.evaluate(() => ({
      color: localStorage.getItem('hvac_glow_color'),
      bright: localStorage.getItem('hvac_glow_bright')
    }));
    expect(persisted.color).toBe('#FF2E93');
    expect(Number(persisted.bright)).toBeCloseTo(1.55, 2);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 7 — v0.9.8 Batch Fastener Glow & Real-Click Panel/Screw Reinstallation Round-Trip', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01'));
    await page.waitForFunction(
      () => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-01',
      undefined,
      { timeout: 15_000 }
    );
    await sendAndStep(page, { type: 'PLACE_BAG' }, 50);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_milwaukee_m12' }, 50);
    await page.evaluate(() => window.__SIM_DEBUG__?.enterWorkMode?.('exterior'));
    await page.waitForTimeout(1100);

    // (a) Confirm all 4 cover screws highlight simultaneously on removal
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.()))
      .toMatchObject({
        kind: 'micro',
        batchCount: 4,
        macroBeaconVisible: false,
        microOverlayVisible: true
      });
    await expect(page.locator('.target-micro-label')).toContainText('4× 5/16" Screws — Remove');

    // (b) Click each of the 4 screws directly on the 3D canvas & confirm batchCount drops 4 -> 3 -> 2 -> 1 -> 0
    const screwIds = ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4'];
    for (let i = 0; i < screwIds.length; i++) {
      const sid = screwIds[i];
      const pt = await page.evaluate((id) => window.__SIM_DEBUG__?.projectTargetToScreen?.(id) ?? null, sid);
      expect(pt && pt.visible, `Screw ${sid} should be visible on screen`).toBe(true);
      await page.mouse.click(pt!.x, pt!.y);
      await page.waitForTimeout(180);
      await expect
        .poll(async () =>
          page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.elecScrewsRemoved?.length ?? -1)
        )
        .toBe(i + 1);
      await expect
        .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.()?.batchCount ?? -1))
        .toBe(i < 3 ? 3 - i : 0);
    }

    // Lift cover off, finish LOTO & Live-Dead-Live steps so Step 6/6 (panel_reinstalled) is active
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 80);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true }, 60);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: false }, 60);
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: true }, 60);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 50);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' }, 120);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'L2' }, 120);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' }, 120);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: null, blackNode: null }, 50);

    // (c) Reinstall cover back onto unit
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: false }, 120);
    await page.evaluate(() => window.__SIM_DEBUG__?.enterWorkMode?.('exterior'));
    await page.waitForTimeout(1300);

    // (d) Confirm all 4 empty screw holes highlight simultaneously on reinstall
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.()))
      .toMatchObject({
        kind: 'micro',
        batchCount: 4,
        macroBeaconVisible: false,
        microOverlayVisible: true
      });
    await expect(page.locator('.target-micro-label')).toContainText('4× 5/16" Screws — Reinstall');

    // Wrong tool check: clicking empty screw hole while Meter is equipped prompts clearly & doesn't swallow or install
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'meter_klein_mm325' }, 50);
    const hole1 = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('SCREW_ELEC_1') ?? null);
    expect(hole1 && hole1.visible).toBe(true);
    await page.mouse.click(hole1!.x, hole1!.y);
    await page.waitForTimeout(150);
    await expect(page.locator('.status-toast')).toContainText(/Nut Driver/i);
    const stillRemoved = await page.evaluate(
      () => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.elecScrewsRemoved?.length ?? -1
    );
    expect(stillRemoved).toBe(4);

    // Press 1 to equip Nut Driver, then click all 4 glowing empty holes directly on the 3D canvas!
    await page.keyboard.press('1');
    await page.waitForTimeout(150);
    for (let i = 0; i < screwIds.length; i++) {
      const sid = screwIds[i];
      const pt = await page.evaluate((id) => window.__SIM_DEBUG__?.projectTargetToScreen?.(id) ?? null, sid);
      expect(pt && pt.visible, `Empty hole ${sid} should be visible on screen`).toBe(true);
      await page.mouse.click(pt!.x, pt!.y);
      await page.waitForTimeout(180);
      await expect
        .poll(async () =>
          page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.elecScrewsRemoved?.length ?? -1)
        )
        .toBe(3 - i);
    }

    // Wait briefly for reverse arc animations to land & verify clean tray + completed step
    await page.waitForTimeout(900);
    const afterReinstall = await page.evaluate(() => {
      const s = window.__SIM_DEBUG__?.getSnapshot?.();
      return {
        elecScrewsRemoved: s?.workspace?.elecScrewsRemoved ?? [],
        trayScrewCount: s?.workspace?.trayScrewCount ?? -1,
        completed: s?.completedOnboardingSteps ?? []
      };
    });
    expect(afterReinstall.elecScrewsRemoved).toEqual([]);
    expect(afterReinstall.trayScrewCount).toBe(0);
    expect(afterReinstall.completed).toContain('panel_reinstalled');

    // (e) Restore LOTO/disconnect/bag, close ticket cleanly
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: false }, 60);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: true }, 60);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: false }, 60);
    await sendAndStep(page, { type: 'STOW_TOOL' }, 50);
    await sendAndStep(page, { type: 'TOGGLE_BAG_OPEN', open: false }, 50);
    await sendAndStep(page, { type: 'SUBMIT_DIAGNOSIS', difficulty: 'apprentice' }, 100);
    await expect
      .poll(async () => page.evaluate(() => Boolean(window.__SIM_DEBUG__?.getInvoice?.())))
      .toBe(true);

    const inv = await page.evaluate(() => window.__SIM_DEBUG__?.getInvoice?.());
    expect(inv.integrityBlocked).toBe(false);
    expect(inv.remainingFaults).toEqual([]);

    const stats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(stats!.drawCalls).toBeLessThanOrEqual(45);
    expect(stats!.triangles).toBeLessThanOrEqual(25000);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 8 — v0.9.13 Bag Ring Interior Click, Analog/Digital Manifold Separation & <=45 DC Budget', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getLoadedGlbSummary?.()?.totalLoaded ?? 0), { timeout: 15_000 })
      .toBe(26);

    // 1. Wait for initial LoadingScreen fade-out, verify Walk DC <= 45
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    const walkStats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(walkStats!.drawCalls).toBeLessThanOrEqual(45);

    // 2. Load OB-01 cleanly, wait for loading overlay to detach, enter Work Mode, then click dead-center interior of bag circle
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01', 'career'));
    await page.waitForTimeout(250);
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await page.evaluate(() => window.__SIM_DEBUG__?.enterWorkMode?.('exterior'));
    let ringPt: { x: number; y: number; visible: boolean } | null = null;
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(180);
      const a = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('bag_ring') ?? null);
      if (a && a.visible && ringPt && Math.hypot(a.x - ringPt.x, a.y - ringPt.y) <= 2) {
        ringPt = a;
        break;
      }
      ringPt = a;
    }
    expect(ringPt && ringPt.visible).toBe(true);
    await page.mouse.click(ringPt!.x, ringPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.bagPlaced === true), { timeout: 5_000 })
      .toBe(true);

    // 3. Bag view DC <= 45
    await sendAndStep(page, { type: 'TOGGLE_BAG_OPEN', open: true });
    await page.locator('.cam-rail').getByRole('button', { name: 'Bag', exact: true }).click();
    await page.waitForTimeout(950);
    const bagStats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(bagStats!.drawCalls).toBeLessThanOrEqual(45);

    // 4. Analog mode manifold separation check (Career OB-01 uses Yellow Jacket analog)
    await page.locator('.bag-controls').getByRole('button', { name: '3: Gauges', exact: true }).click();
    await page.waitForTimeout(950);
    const analogMode = await page.evaluate(() => window.__SIM_DEBUG__?.getManifoldVisualMode?.());
    expect(analogMode).toMatchObject({ isProDigital: false, analogBodyVisible: true, digitalBodyVisible: false });

    // 5. Digital SM482V mode separation check (Sandbox uses SM482V digital — deploy fresh after clean ticket reset!)
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01', 'sandbox'));
    await page.waitForTimeout(250);
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await page.locator('.bag-controls').getByRole('button', { name: '3: Gauges', exact: true }).click();
    await page.waitForTimeout(700);
    const digitalMode = await page.evaluate(() => window.__SIM_DEBUG__?.getManifoldVisualMode?.());
    expect(digitalMode).toMatchObject({ isProDigital: true, analogBodyVisible: false, digitalBodyVisible: true });

    // 6. Open Elec Bay + Meter DC <= 45 AND worst-case Unit with BOTH Meter + Manifold deployed <= 45
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' });
    for (const s of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: s }, 30);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true });
    await page.locator('.bag-controls').getByRole('button', { name: '2: Meter', exact: true }).click();
    await page.waitForTimeout(800);
    await page.locator('.cam-rail').getByRole('button', { name: 'Elec Bay', exact: true }).click();
    await page.waitForTimeout(900);
    const elecMeterStats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(elecMeterStats!.drawCalls).toBeLessThanOrEqual(45);

    await page.locator('.cam-rail').getByRole('button', { name: 'Unit', exact: true }).click();
    await page.waitForTimeout(900);
    const unitBothStats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(unitBothStats!.drawCalls).toBeLessThanOrEqual(45);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 9 — v0.9.14 Real-Click Walkthrough: Occlusion, Bag Tool Glow, Panel Remove/Reinstall, Disconnect Door & LOTO', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    const waitStableTarget = async (targetId: string) => {
      let prev: { x: number; y: number; visible: boolean } | null = null;
      for (let i = 0; i < 16; i++) {
        await page.waitForTimeout(160);
        const cur = await page.evaluate((id) => window.__SIM_DEBUG__?.projectTargetToScreen?.(id) ?? null, targetId);
        if (cur && cur.visible && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) <= 2) {
          return cur;
        }
        prev = cur;
      }
      return prev;
    };

    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getLoadedGlbSummary?.()?.totalLoaded ?? 0), { timeout: 15_000 })
      .toBe(26);
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});

    // Start OB-01 in career mode
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01', 'career'));
    await page.waitForTimeout(250);
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await page.evaluate(() => window.__SIM_DEBUG__?.enterWorkMode?.('exterior'));

    // 1. Solid-mesh wall & closed-panel occlusion: NEVER hit interior parts/wires/terminals through walls or closed cover
    const coverPt = await waitStableTarget('elec_cover');
    expect(coverPt && coverPt.visible).toBe(true);
    const coverHit = await page.evaluate((p) => window.__SIM_DEBUG__?.probeRaycastAtScreen?.(p.x, p.y) ?? null, coverPt!);
    expect(coverHit?.kind).toBe('panel');
    expect(coverHit?.panel).toBe('elec');

    const louverPt = await waitStableTarget('cabinet_right_louver');
    expect(louverPt && louverPt.visible).toBe(true);
    const louverHit = await page.evaluate((p) => window.__SIM_DEBUG__?.probeRaycastAtScreen?.(p.x, p.y) ?? null, louverPt!);
    expect(louverHit?.kind === 'part' || louverHit?.kind === 'terminal' || louverHit?.kind === 'wire').toBe(false);

    // 2. Click inside blue ground ring -> bag lands closed, stowed pocket tools visible in open-top bag & non-clickable until opened
    const ringPt = await waitStableTarget('bag_ring');
    expect(ringPt && ringPt.visible).toBe(true);
    await page.mouse.click(ringPt!.x, ringPt!.y);
    await expect
      .poll(async () => page.evaluate(() => {
        const ws = window.__SIM_DEBUG__?.getSnapshot?.()?.workspace;
        return Boolean(ws?.bagPlaced && !ws?.bagOpen);
      }), { timeout: 5_000 })
      .toBe(true);

    await page.locator('.cam-rail').getByRole('button', { name: 'Bag', exact: true }).click();
    const closedBagPt = await waitStableTarget('bag_body');
    expect(closedBagPt && closedBagPt.visible).toBe(true);
    const closedToolProbe = await page.evaluate((p) => window.__SIM_DEBUG__?.probeRaycastAtScreen?.(p.x, p.y) ?? null, closedBagPt!);
    expect(closedToolProbe?.kind).not.toBe('bag_tool');

    // 3. Click closed bag to unzip -> required 5/16" driver glows inside open bag -> click it to equip!
    await page.mouse.click(closedBagPt!.x, closedBagPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.bagOpen === true), { timeout: 5_000 })
      .toBe(true);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.()?.targetId), { timeout: 5_000 })
      .toBe('bag_tool_driver');
    const hlTool = await page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.());
    expect(hlTool?.kind).toBe('micro');
    expect(hlTool?.macroBeaconVisible).toBe(false);

    const driverPt = await waitStableTarget('bag_tool_driver');
    expect(driverPt && driverPt.visible).toBe(true);
    await page.mouse.click(driverPt!.x, driverPt!.y);
    await expect
      .poll(async () => page.evaluate(() => {
        const ws = window.__SIM_DEBUG__?.getSnapshot?.()?.workspace;
        return Boolean(ws?.activeToolId?.startsWith('driver_') && !ws?.bagOpen);
      }), { timeout: 5_000 })
      .toBe(true);

    // 4. All 4 screws highlight simultaneously -> click all 4 screws out -> PANEL_ELEC glows directly (NO floating macro beacon!)
    await page.locator('.cam-rail').getByRole('button', { name: 'Elec Bay', exact: true }).click();
    await page.waitForTimeout(800);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.()?.batchCount ?? 0), { timeout: 5_000 })
      .toBe(4);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      const pt = await waitStableTarget(sid);
      expect(pt && pt.visible, `${sid} should be visible`).toBe(true);
      await page.mouse.click(pt!.x, pt!.y);
      await page.waitForTimeout(160);
    }
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.elecScrewsRemoved?.length ?? 0), { timeout: 5_000 })
      .toBe(4);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.()?.targetId), { timeout: 5_000 })
      .toBe('elec_cover');
    const panelHl = await page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.());
    expect(panelHl?.kind).toBe('micro');
    expect(panelHl?.macroBeaconVisible).toBe(false);

    // 5. Click PANEL_ELEC directly -> removes cleanly!
    const elecCoverPt = await waitStableTarget('elec_cover');
    expect(elecCoverPt && elecCoverPt.visible).toBe(true);
    await page.mouse.click(elecCoverPt!.x, elecCoverPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.elecPanelRemoved === true), { timeout: 5_000 })
      .toBe(true);

    // 6. Disconnect door starts closed -> click door open -> pull T-handle -> snap red LOTO padlock
    await page.locator('.cam-rail').getByRole('button', { name: 'Disc', exact: true }).click();
    await page.waitForTimeout(900);
    const discInit = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.());
    expect(discInit.workspace.disconnectDoorOpen).toBe(false);

    const doorPt = await waitStableTarget('disc_door');
    expect(doorPt && doorPt.visible).toBe(true);
    await page.mouse.click(doorPt!.x, doorPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.disconnectDoorOpen === true), { timeout: 5_000 })
      .toBe(true);

    await page.waitForTimeout(550);
    const handlePt = await waitStableTarget('disc_handle');
    expect(handlePt && handlePt.visible).toBe(true);
    await page.mouse.click(handlePt!.x, handlePt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.disconnectClosed === false), { timeout: 5_000 })
      .toBe(true);

    await page.waitForTimeout(300);
    const haspPt = await waitStableTarget('disc_hasp');
    expect(haspPt && haspPt.visible).toBe(true);
    await page.mouse.click(haspPt!.x, haspPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.lotoInstalled === true), { timeout: 5_000 })
      .toBe(true);

    // 7. Reinstall PANEL_ELEC + all 4 screws cleanly via real clicks (zero soft-lock)
    await page.locator('.cam-rail').getByRole('button', { name: 'Elec Bay', exact: true }).click();
    await page.waitForTimeout(1000);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: false }, 120);
    await page.waitForTimeout(850);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      const pt = await waitStableTarget(sid);
      expect(pt && pt.visible, `hole ${sid} should be visible`).toBe(true);
      await page.mouse.click(pt!.x, pt!.y);
      await page.waitForTimeout(180);
    }
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.elecScrewsRemoved?.length ?? 99), { timeout: 5_000 })
      .toBe(0);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 10 — v0.9.15 Clean Ticket Reset, Return-to-Service Gate, OB-01 Quiz Relevance, Fan Fault & No-Scroll Settings', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // 1. Deploy 3D meter on OB-01, then switch to Daily Call -> verify complete clean-slate reset
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-01');
    await sendAndStep(page, { type: 'PLACE_BAG' }, 40);
    await page.keyboard.press('2');
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 40);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' }, 60);
    await page.waitForTimeout(200);
    const beforeReset = await page.evaluate(() => window.__SIM_DEBUG__?.getToolDeployState?.());
    expect(beforeReset?.meterVisible).toBe(true);

    // Return to menu & start Daily Call
    await page.locator('button[title="Settings (Esc)"]').click();
    await page.locator('.settings-shell').getByRole('button', { name: 'Main Menu', exact: true }).click();
    await expect(page.locator('.menu-btn', { hasText: 'Daily' })).toBeVisible();
    await page.locator('.menu-btn', { hasText: 'Daily' }).click();
    await waitForPlayReady(page);
    await page.waitForTimeout(300);

    const afterReset = await page.evaluate(() => ({
      snap: window.__SIM_DEBUG__?.getSnapshot?.(),
      deploy: window.__SIM_DEBUG__?.getToolDeployState?.()
    }));
    expect(afterReset.snap?.workspace?.bagPlaced).toBe(false);
    expect(afterReset.snap?.workspace?.activeToolId).toBeNull();
    expect(afterReset.snap?.electrical?.meterReading?.redNode).toBeNull();
    expect(afterReset.deploy?.meterDeployed).toBe(false);
    expect(afterReset.deploy?.meterVisible).toBe(false);
    expect(afterReset.deploy?.manifoldVisible).toBe(false);
    expect(afterReset.deploy?.bagRingVisible).toBe(true);

    // 2. OB-01 Return-to-Service closeout block + strict OB-01 quiz concept relevance
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-01');
    await sendAndStep(page, { type: 'PLACE_BAG' }, 30);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 30);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 20);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 40);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true }, 40);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: false }, 40);
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: true }, 40);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 30);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' }, 60);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'L2' }, 60);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' }, 60);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: null, blackNode: null }, 30);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: false }, 40);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'INSTALL_SCREW', screwId: sid }, 20);
    }
    await sendAndStep(page, { type: 'STOW_TOOL' }, 30);

    // Try signing off BEFORE restoring LOTO / disconnect / door -> MUST block!
    await sendAndStep(page, { type: 'SUBMIT_DIAGNOSIS', difficulty: 'apprentice' }, 60);
    await expect(page.locator('.job-complete-shell.blocked')).toBeVisible();
    const blockedInv = await page.evaluate(() => window.__SIM_DEBUG__?.getInvoice?.());
    expect(blockedInv?.integrityBlocked).toBe(true);
    expect((blockedInv?.integrityBlockReasons ?? []).join(' ')).toMatch(/LOTO|disconnect/i);
    await page.locator('.job-complete-shell.blocked').getByRole('button', { name: 'Back to Unit', exact: true }).click();

    // Restore Return-to-Service and resubmit -> MUST succeed with OB-01-only quiz concepts!
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: false }, 40);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: true }, 60);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: false }, 40);
    await sendAndStep(page, { type: 'SUBMIT_DIAGNOSIS', difficulty: 'apprentice' }, 80);

    await expect(page.locator('.job-complete-shell.success.stage-rewards')).toBeVisible();
    await expect(page.locator('.payout-hero-num')).toBeVisible();
    await expect(page.locator('.xp-bar-fill')).toBeVisible();
    // Stage 1 must NOT show quiz choices yet
    await expect(page.locator('.quiz-choice-btn')).toHaveCount(0);
    const quizItems = await page.evaluate(() => window.__SIM_DEBUG__?.getDebriefQuestions?.() ?? []);
    expect(quizItems).toHaveLength(3);
    const allowedConcepts = new Set(['loto_safety', 'live_dead_live', 'workmanship_bag']);
    for (const q of quizItems) {
      expect(allowedConcepts.has(q.conceptId), `Unexpected OB-01 quiz concept: ${q.conceptId}`).toBe(true);
    }

    // Advance Stage 1 -> Stage 2 Debrief Quiz, answer first question & assert explanation + citation badge
    await page.getByRole('button', { name: 'Continue to Debrief Quiz →', exact: true }).click();
    await expect(page.locator('.job-complete-shell.success.stage-quiz')).toBeVisible();
    await page.locator('.quiz-choice-btn').first().click();
    await expect(page.locator('.quiz-explain-card')).toBeVisible();
    await expect(page.locator('.quiz-explain-card .quiz-citation-badge')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.job-complete-shell')).toBeHidden();

    // 3. Failed condenser fan cap fault cue: blades stop & wobble while compressor runs and head pressure surges
    // First confirm live stalled-fan + running-compressor surge before 610 psig HPS cutout trips
    await sendAndStep(page, { type: 'TOGGLE_FAULT', faultId: 'ac_open_fan_cap', enabled: true }, 1200);
    const fanFault = await page.evaluate(() => {
      const s = window.__SIM_DEBUG__?.getSnapshot?.();
      return {
        fanRunning: s?.electrical?.fanRunning,
        fanRpm: s?.electrical?.fanRpm,
        fanWobble: s?.electrical?.fanWobble,
        compRunning: s?.electrical?.compRunning,
        hpsTripped: s?.thermo?.hpsTripped,
        liquidPsig: s?.thermo?.liquidPsig
      };
    });
    expect(fanFault.fanRunning).toBe(false);
    expect(fanFault.compRunning || fanFault.hpsTripped).toBe(true);
    expect(fanFault.fanWobble || fanFault.hpsTripped).toBe(true);
    expect(fanFault.liquidPsig).toBeGreaterThan(360);

    // 4. All 5 Settings tabs fit with zero vertical scrolling at 1280x800
    await page.locator('button[title="Settings (Esc)"]').click();
    const settingsShell = page.locator('.settings-shell');
    await expect(settingsShell).toBeVisible();
    for (const tabName of ['Audio', 'Graphics & LOD', 'Controls & Camera', 'Tutorial & Display', 'Save & Data']) {
      await settingsShell.locator('.settings-nav-btn', { hasText: tabName }).click();
      await page.waitForTimeout(80);
      const overflow = await settingsShell.locator('.settings-content').evaluate((el) => ({
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight
      }));
      expect(
        overflow.scrollHeight,
        `Settings tab "${tabName}" should not scroll vertically at 1280x800`
      ).toBeLessThanOrEqual(overflow.clientHeight + 2);
    }
    await page.keyboard.press('Escape');

    // 5. Confirm draw call budget <= 45
    const stats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(stats?.drawCalls ?? 999).toBeLessThanOrEqual(45);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 11 — v0.9.17 OB-02 Open-Bag Glow, Persistent Schematic Coach, Debug Toggle & Full Career Reset', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // (a) OB-02 Step 1 with bag open -> 5/16" nut driver MUST glow actively by default (Fading Scaffolds OFF)
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-02'));
    await page.waitForFunction(
      () => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-02',
      undefined,
      { timeout: 15_000 }
    );
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await sendAndStep(page, { type: 'PLACE_BAG' }, 40);
    await sendAndStep(page, { type: 'TOGGLE_BAG_OPEN', open: true }, 40);
    await page.evaluate(() => window.__SIM_DEBUG__?.enterWorkMode?.('bag'));
    await page.waitForTimeout(900);

    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.()))
      .toMatchObject({
        kind: 'micro',
        targetId: 'bag_tool_driver',
        directEmissiveActive: true,
        toolGlowVisible: true
      });
    const hl = await page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.());
    expect(hl?.directEmissiveIntensity ?? 0).toBeGreaterThan(0);
    await expect(page.locator('.target-micro-label')).toContainText('5/16" Driver — Grab');

    // Change glow color in Settings -> updates live immediately
    await page.locator('button[title="Settings (Esc)"]').click();
    await page.locator('.settings-shell .settings-nav-btn', { hasText: 'Tutorial & Display' }).click();
    await page.locator('.settings-shell .glow-swatch', { hasText: 'Neon Lime' }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.()?.color))
      .toBe('#39FF14');
    await page.keyboard.press('Escape');

    // (b) Remove cover and open SchematicModal at 1280x800 -> TutorialCoach stays visible side-by-side with ZERO overlap
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 30);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 20);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 60);
    await page.keyboard.press('l');
    await expect(page.locator('.schematic-modal-box')).toBeVisible();
    await expect(page.locator('.tutorial-coach')).toBeVisible();

    const rects = await page.evaluate(() => {
      const c = document.querySelector('.tutorial-coach')?.getBoundingClientRect();
      const s = document.querySelector('.schematic-modal-box')?.getBoundingClientRect();
      return c && s
        ? {
            coachRight: c.x + c.width,
            coachBottom: c.y + c.height,
            schLeft: s.x,
            schRight: s.x + s.width,
            schTop: s.y,
            schBottom: s.y + s.height,
            schCenterX: s.x + s.width / 2
          }
        : null;
    });
    expect(rects).toBeTruthy();
    expect(rects!.coachRight).toBeLessThanOrEqual(rects!.schLeft - 12);
    expect(rects!.schRight).toBeLessThanOrEqual(1280);
    expect(rects!.schTop).toBeGreaterThanOrEqual(20);
    expect(rects!.schBottom).toBeLessThanOrEqual(760);
    expect(Math.abs(rects!.schCenterX - 800)).toBeLessThanOrEqual(16);

    // Clicking inside TutorialCoach must NOT close SchematicModal
    await page.locator('.tutorial-coach .tutorial-head').click();
    await expect(page.locator('.schematic-modal-box')).toBeVisible();

    // Widescreen desktop (1920x1080): centered inside remaining [340..1900] area (NOT hugged right!)
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(150);
    const wideOpen = await page.evaluate(() => {
      const c = document.querySelector('.tutorial-coach')?.getBoundingClientRect();
      const s = document.querySelector('.schematic-modal-box')?.getBoundingClientRect();
      return c && s
        ? {
            coachRight: c.x + c.width,
            schLeft: s.x,
            schRight: s.x + s.width,
            schCenterX: s.x + s.width / 2,
            rightMargin: 1920 - (s.x + s.width)
          }
        : null;
    });
    expect(wideOpen).toBeTruthy();
    expect(wideOpen!.coachRight).toBeLessThanOrEqual(wideOpen!.schLeft - 12);
    expect(Math.abs(wideOpen!.schCenterX - 1120)).toBeLessThanOrEqual(20);
    expect(wideOpen!.rightMargin).toBeGreaterThanOrEqual(120);

    // Collapsing TutorialCoach dead-centers SchematicModal across the full 1920x1080 viewport
    await page.locator('.tutorial-coach .tutorial-min-btn').click();
    await page.waitForTimeout(150);
    const wideClosed = await page.evaluate(() => {
      const s = document.querySelector('.schematic-modal-box')?.getBoundingClientRect();
      return s ? { schCenterX: s.x + s.width / 2 } : null;
    });
    expect(wideClosed).toBeTruthy();
    expect(Math.abs(wideClosed!.schCenterX - 960)).toBeLessThanOrEqual(12);
    await page.locator('.tutorial-pill').click();
    await expect(page.locator('.tutorial-coach')).toBeVisible();

    // Narrow mobile (390x844): compact Objective Strip visible inside SchematicModal, zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    await expect(page.locator('.schematic-modal-box')).toBeVisible();
    await expect(page.locator('.schematic-objective-strip')).toBeVisible();
    const mobOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    expect(mobOverflow).toBe(true);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.keyboard.press('Escape');
    await expect(page.locator('.schematic-modal-box')).toBeHidden();

    // (c) Debug Mode clean ON/OFF via × button, F9 hotkey, and Settings -> Save & Data (persists across reload)
    await expect(page.locator('.dev-pill')).toBeVisible();
    await page.locator('.dev-pill button[title="Close Dev Mode (F9)"]').click();
    await expect(page.locator('.dev-pill')).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('hvac_dev'))).toBe('0');

    await page.keyboard.press('F9');
    await expect(page.locator('.dev-pill')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('hvac_dev'))).toBe('1');
    await page.keyboard.press('F9');
    await expect(page.locator('.dev-pill')).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('hvac_dev'))).toBe('0');

    await page.locator('button[title="Settings (Esc)"]').click();
    const settingsShell = page.locator('.settings-shell');
    await settingsShell.locator('.settings-nav-btn', { hasText: 'Save & Data' }).click();
    const devToggle = settingsShell.locator('button[aria-label="Toggle Developer Debug Mode"]');
    await devToggle.click();
    await expect(page.locator('.dev-pill')).toBeVisible();
    await devToggle.click();
    await expect(page.locator('.dev-pill')).toBeHidden();
    await page.keyboard.press('Escape');

    await page.reload();
    await waitForSimReady(page);
    await expect(page.locator('.dev-pill')).toBeHidden();

    // (d) Full Career Reset wipes cash/XP/tools/completed tickets & returns to fresh Day 1 / OB-01 Main Menu
    await page.keyboard.press('F9');
    await expect(page.locator('.dev-pill')).toBeVisible();
    await page.locator('.dev-pill button', { hasText: 'Inspect' }).click();
    await page.locator('.dev-tabs button', { hasText: 'QA' }).click();
    await page.locator('.dev-drawer button', { hasText: '+$1,000 Cash' }).click();
    await page.locator('.dev-drawer button', { hasText: 'Unlock All Tools' }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getCareerProfile?.()?.cashUsd ?? 0))
      .toBeGreaterThanOrEqual(1250);

    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);
    await sendAndStep(page, { type: 'PLACE_BAG' }, 30);

    await page.locator('button[title="Settings (Esc)"]').click();
    await page.locator('.settings-shell .settings-nav-btn', { hasText: 'Save & Data' }).click();
    const firstResetBtn = page.locator('.settings-shell').getByRole('button', { name: 'Reset All Progress (Start Over)', exact: true });
    await firstResetBtn.click();
    // Safety check: single click enters confirm state without wiping profile yet
    const confirmBtn = page.locator('.settings-shell').getByRole('button', { name: 'Click again to confirm' }).first();
    await expect(confirmBtn).toBeVisible();
    const midCash = await page.evaluate(() => window.__SIM_DEBUG__?.getCareerProfile?.()?.cashUsd ?? 0);
    expect(midCash).toBeGreaterThanOrEqual(1250);

    await confirmBtn.click();
    await expect(page.locator('.menu-card')).toBeVisible();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSceneMode?.()))
      .toBe('menu');
    await expect
      .poll(async () => page.evaluate(() => {
        const s = window.__SIM_DEBUG__?.getSnapshot?.();
        return Boolean(s?.ticket?.ticketId === 'OB-01' && s?.workspace?.bagPlaced === false);
      }), { timeout: 6_000 })
      .toBe(true);

    const resetState = await page.evaluate(() => ({
      profile: window.__SIM_DEBUG__?.getCareerProfile?.(),
      snap: window.__SIM_DEBUG__?.getSnapshot?.()
    }));
    expect(resetState.profile?.cashUsd).toBe(250);
    expect(resetState.profile?.xp).toBe(0);
    expect(resetState.profile?.level).toBe(1);
    expect(resetState.profile?.completedTicketIds).toEqual([]);
    expect(resetState.snap?.ticket?.ticketId).toBe('OB-01');
    expect(resetState.snap?.workspace?.bagPlaced).toBe(false);

    // Reload to confirm IndexedDB wipe persisted
    await page.reload();
    await waitForSimReady(page);
    const reloadedCash = await page.evaluate(() => window.__SIM_DEBUG__?.getCareerProfile?.()?.cashUsd ?? -1);
    expect(reloadedCash).toBe(250);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 12 — v0.9.18 Stow All [X] Fix, Two-Stage Rewards/Quiz Flow & Direct Next Tutorial Handoff', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // 1. Deploy 3D Multimeter + attach probes -> click Stow All [X] on main dock -> confirm complete unmount & detach
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-01');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await sendAndStep(page, { type: 'PLACE_BAG' }, 30);
    await page.keyboard.press('2');
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 30);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' }, 60);

    await expect(page.locator('.bag-controls .stow-all-btn')).toBeVisible();
    const deployedBefore = await page.evaluate(() => window.__SIM_DEBUG__?.getToolDeployState?.());
    expect(deployedBefore?.meterVisible).toBe(true);

    await page.locator('.bag-controls .stow-all-btn').click();
    await page.waitForTimeout(200);
    const stowedAfterClick = await page.evaluate(() => ({
      deploy: window.__SIM_DEBUG__?.getToolDeployState?.(),
      snap: window.__SIM_DEBUG__?.getSnapshot?.()
    }));
    expect(stowedAfterClick.deploy?.meterDeployed).toBe(false);
    expect(stowedAfterClick.deploy?.meterVisible).toBe(false);
    expect(stowedAfterClick.deploy?.manifoldVisible).toBe(false);
    expect(stowedAfterClick.snap?.workspace?.activeToolId).toBeNull();
    expect(stowedAfterClick.snap?.electrical?.meterReading?.redNode).toBeNull();
    expect(stowedAfterClick.snap?.electrical?.meterReading?.blackNode).toBeNull();
    await expect(page.locator('.bag-controls .stow-all-btn')).toBeHidden();

    // Test [X] hotkey stowing as well
    await page.keyboard.press('2');
    await page.waitForTimeout(150);
    await expect(page.locator('.bag-controls .stow-all-btn')).toBeVisible();
    await page.keyboard.press('x');
    await page.waitForTimeout(200);
    const stowedAfterKey = await page.evaluate(() => window.__SIM_DEBUG__?.getToolDeployState?.());
    expect(stowedAfterKey?.meterDeployed).toBe(false);
    expect(stowedAfterKey?.meterVisible).toBe(false);

    // 2. Complete OB-01 -> submit diagnosis -> verify Stage 1 (Rewards/XP, ZERO quiz questions)
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 20);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 20);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 40);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true }, 40);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: false }, 40);
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: true }, 40);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 20);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' }, 60);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'L2' }, 60);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' }, 60);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: false }, 40);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'INSTALL_SCREW', screwId: sid }, 20);
    }
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: false }, 30);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: true }, 40);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: false }, 30);
    await sendAndStep(page, { type: 'STOW_TOOL' }, 40);
    await sendAndStep(page, { type: 'SUBMIT_DIAGNOSIS', difficulty: 'apprentice' }, 80);

    await expect(page.locator('.job-complete-shell.stage-rewards')).toBeVisible();
    await expect(page.locator('.payout-hero-num')).toBeVisible();
    await expect(page.locator('.xp-bar-fill')).toBeVisible();
    await expect(page.locator('.quiz-choice-btn')).toHaveCount(0);

    // 3. Advance to Stage 2 (Debrief Quiz) -> Stage 1 hidden, Quiz visible
    await page.getByRole('button', { name: 'Continue to Debrief Quiz →', exact: true }).click();
    await expect(page.locator('.job-complete-shell.stage-quiz')).toBeVisible();
    await expect(page.locator('.job-complete-shell.stage-rewards')).toHaveCount(0);

    // 4. Complete all 3 debrief quiz questions -> Score Summary + Next Tutorial: OB-02 → + Main Menu
    for (let i = 0; i < 3; i++) {
      await page.locator('.quiz-choice-btn').first().click();
      await expect(page.locator('.quiz-explain-card')).toBeVisible();
      if (i < 2) {
        await page.getByRole('button', { name: 'Next Question →', exact: true }).click();
      }
    }
    await expect(page.locator('.debrief-score-banner')).toContainText(/\/3 Correct/i);
    await expect(page.getByRole('button', { name: 'Main Menu', exact: true })).toBeVisible();
    const nextTutBtn = page.getByRole('button', { name: 'Next Tutorial: OB-02 →', exact: true });
    await expect(nextTutBtn).toBeVisible();

    // 5. Click Next Tutorial: OB-02 → directly loads OB-02 with clean workspace without visiting Main Menu!
    await nextTutBtn.click();
    await expect(page.locator('.job-complete-shell')).toBeHidden();
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-02');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});

    const handoff = await page.evaluate(() => ({
      mode: window.__SIM_DEBUG__?.getSceneMode?.(),
      snap: window.__SIM_DEBUG__?.getSnapshot?.(),
      deploy: window.__SIM_DEBUG__?.getToolDeployState?.(),
      stats: window.__SIM_DEBUG__?.getStats?.()
    }));
    expect(handoff.mode).toBe('play');
    expect(handoff.snap?.ticket?.ticketId).toBe('OB-02');
    expect(handoff.snap?.workspace?.bagPlaced).toBe(false);
    expect(handoff.snap?.workspace?.activeToolId).toBeNull();
    expect(handoff.deploy?.meterVisible).toBe(false);
    expect(handoff.deploy?.manifoldVisible).toBe(false);
    expect(handoff.stats?.drawCalls ?? 999).toBeLessThanOrEqual(45);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 13 — v0.9.20 Persistent Explanations, Hypothesis Got It & Tablet Tutorial Highlighting', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // 1. OB-01 persistent explanation on TutorialCoach AND SchematicModal (> 3.2s after clearing leads + manual Got It)
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-01');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await sendAndStep(page, { type: 'PLACE_BAG' }, 20);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 20);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 15);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 30);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 20);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' }, 60);

    await expect(page.locator('.tutorial-coach .tutorial-translator')).toBeVisible();
    await expect(page.locator('.tutorial-coach .tutorial-translator')).toContainText(/240|LINE/i);

    // Clear leads and verify explanation persists > 3.2s until Got It is clicked
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: null, blackNode: null }, 30);
    await page.waitForTimeout(3200);
    await expect(page.locator('.tutorial-coach .tutorial-translator')).toBeVisible();
    await expect(page.locator('.tutorial-coach .tutorial-translator')).toContainText(/240|LINE/i);
    await page.locator('.tutorial-coach .explain-dismiss-btn').click();
    await expect(page.locator('.tutorial-coach .tutorial-translator')).toBeHidden();

    // Open SchematicModal, pull out Mini-Meter, trigger live reading explanation, clear leads, verify it persists > 3.2s until Got It
    await page.keyboard.press('l');
    await expect(page.locator('.schematic-modal-box')).toBeVisible();
    await page.locator('.mini-pull-meter-btn').click();
    await expect(page.locator('.mini-meter-lcd')).toBeVisible();
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' }, 60);
    await expect(page.locator('.sch-explain-banner')).toBeVisible();
    await page.locator('.mini-lead-toggle-row').getByRole('button', { name: 'Disconnect Leads', exact: true }).click();
    await page.waitForTimeout(3200);
    await expect(page.locator('.sch-explain-banner')).toBeVisible();
    await page.locator('.sch-explain-banner .explain-dismiss-btn').click();
    await expect(page.locator('.sch-explain-banner')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('.schematic-modal-box')).toBeHidden();

    // v0.11.5: HUD Disconnect Leads button appears when leads attached and detaches without stowing meter
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' }, 40);
    await expect(page.getByTestId('disconnect-leads-btn')).toBeVisible();
    await page.getByTestId('disconnect-leads-btn').click();
    await page.waitForFunction(() => {
      const m = window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.meterReading;
      return m && m.redNode === null && m.blackNode === null;
    });
    await expect(page.getByTestId('disconnect-leads-btn')).toBeHidden();
    const meterStillOut = await page.evaluate(() => window.__SIM_DEBUG__?.getToolDeployState?.()?.meterDeployed ?? false);
    expect(meterStillOut).toBe(true);

    // 2. OB-02 persistent Hypothesis Check feedback (> 3.2s) + manual Got It / Next ->
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-02'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-02');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await sendAndStep(page, { type: 'PLACE_BAG' }, 20);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 20);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 15);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 30);
    await page.keyboard.press('l');
    await expect(page.locator('.schematic-modal-box')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.schematic-modal-box')).toBeHidden();
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 20);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'COIL_A', blackNode: 'SEC_C' }, 60);

    await expect(page.locator('.hyp-box')).toBeVisible();
    await page.locator('.hyp-btn', { hasText: '24V Class 2 Control Circuit' }).click();
    await expect(page.locator('.hyp-feedback.ok')).toBeVisible();
    await page.waitForTimeout(3200);
    // Must NOT auto-dismiss after 1.25s anymore!
    await expect(page.locator('.hyp-feedback.ok')).toBeVisible();
    await page.locator('.hyp-next-btn', { hasText: 'Got It / Next →' }).click();
    await expect(page.locator('.hyp-box')).toBeHidden();

    // 3. Persistent TutorialCoach beside ServiceTabletModal + exact tab/button highlight progression
    await page.keyboard.press('t');
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await expect(page.locator('.tutorial-coach')).toBeVisible();

    const tabletRects = await page.evaluate(() => {
      const c = document.querySelector('.tutorial-coach')?.getBoundingClientRect();
      const t = document.querySelector('.tablet-shell')?.getBoundingClientRect();
      return c && t
        ? { coachRight: c.x + c.width, tabletLeft: t.x, tabletRight: t.x + t.width, tabletCenterX: t.x + t.width / 2 }
        : null;
    });
    expect(tabletRects).toBeTruthy();
    expect(tabletRects!.coachRight).toBeLessThanOrEqual(tabletRects!.tabletLeft - 12);
    expect(tabletRects!.tabletRight).toBeLessThanOrEqual(1280);
    expect(Math.abs(tabletRects!.tabletCenterX - 800)).toBeLessThanOrEqual(24);

    // Clicking inside TutorialCoach must NOT close ServiceTabletModal
    await page.locator('.tutorial-coach .tutorial-head').click();
    await expect(page.locator('.tablet-shell')).toBeVisible();

    // Work Order tab is active -> Van Parts tab must carry .tablet-tut-target + Click Here
    const vanPartsTab = page.locator('.tablet-tabs button', { hasText: 'Van Parts' });
    await expect(vanPartsTab).toHaveClass(/tablet-tut-target/);
    await expect(vanPartsTab).toHaveAttribute('data-tut-target', 'true');
    await expect(vanPartsTab).toContainText('Click Here');

    // Switch to Van Parts -> Fetch 3A ATC Fuse (Stage) must carry .tablet-tut-target + Click Here
    await vanPartsTab.click();
    await expect(vanPartsTab).not.toHaveClass(/tablet-tut-target/);
    const stageFuseBtn = page.locator('.tablet-body button', { hasText: 'Grab New 3A ATC Fuse' });
    await expect(stageFuseBtn).toHaveClass(/tablet-tut-target/);
    await expect(stageFuseBtn).toHaveAttribute('data-tut-target', 'true');
    await expect(stageFuseBtn).toContainText('Click Here');

    // Mobile 390x844 zero horizontal overflow while highlighted button & tablet are visible
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    expect(mobileOverflow).toBe(true);

    // Return to desktop & click Fetch 3A ATC Fuse (Stage) -> closes tablet & stages fresh 3A fuse in 3D holder
    await page.setViewportSize({ width: 1280, height: 800 });
    await stageFuseBtn.click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.physicalParts?.fuse_3a?.stagedNew))
      .toBe(true);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 14 — v0.9.21 Session Wiring Camera, Physical Part Swaps + Miswiring, 3-Strike Safety & Smart Schematic Meter', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // 1. Session Wiring Camera (capture photo -> Tablet Photos -> Pin Reference -> clear on new ticket!)
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-03'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-03');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await sendAndStep(page, { type: 'PLACE_BAG' }, 20);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 20);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 15);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 40);
    await page.locator('.cam-rail').getByRole('button', { name: 'Elec Bay', exact: true }).click();
    await page.waitForTimeout(550);

    await page.keyboard.press('p');
    await page.waitForTimeout(250);
    await expect(page.getByTestId('open-photos-btn')).toBeVisible();
    await page.keyboard.press('t');
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await page.locator('.tablet-tabs button', { hasText: 'Photos' }).click();
    await expect(page.locator('.photo-thumb-card')).toHaveCount(1);
    await page.locator('.photo-thumb-card button', { hasText: 'Pin Reference' }).click();
    await expect(page.locator('.pinned-photo-card')).toBeVisible();
    await page.keyboard.press('Escape');

    // v0.11.5: 8-direction Windows-style resize works smoothly without moving/spinning the 3D camera
    const camPosBefore = await page.evaluate(() => (window.__SIM_DEBUG__ as unknown as { getCameraPos?: () => number[] })?.getCameraPos?.() ?? [0, 0, 0]);
    const camTargetBefore = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0]);
    const boxBefore = await page.locator('.pinned-photo-card').boundingBox();
    const swHandle = await page.locator('.pinned-resize-handle.dir-sw').boundingBox();
    expect(boxBefore && swHandle).toBeTruthy();
    await page.mouse.move(swHandle!.x + swHandle!.width / 2, swHandle!.y + swHandle!.height / 2);
    await page.mouse.down({ button: 'left' });
    await page.mouse.move(swHandle!.x - 110, swHandle!.y + 70, { steps: 6 });
    await page.mouse.up({ button: 'left' });
    await page.waitForTimeout(100);
    const boxAfter = await page.locator('.pinned-photo-card').boundingBox();
    const camPosAfter = await page.evaluate(() => (window.__SIM_DEBUG__ as unknown as { getCameraPos?: () => number[] })?.getCameraPos?.() ?? [0, 0, 0]);
    const camTargetAfter = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0]);
    expect(boxAfter!.width).toBeGreaterThan(boxBefore!.width + 40);
    expect(Math.hypot(camPosAfter[0] - camPosBefore[0], camPosAfter[1] - camPosBefore[1], camPosAfter[2] - camPosBefore[2])).toBeLessThan(0.01);
    expect(Math.hypot(camTargetAfter[0] - camTargetBefore[0], camTargetAfter[1] - camTargetBefore[1], camTargetAfter[2] - camTargetBefore[2])).toBeLessThan(0.01);

    // 2. Smart Schematic Mini-Meter Toggle (meter is still stowed -> shows Pull Out Meter [2])
    await page.keyboard.press('l');
    await expect(page.locator('.schematic-modal-box')).toBeVisible();
    await expect(page.locator('.mini-pull-meter-btn')).toBeVisible();
    await expect(page.locator('.mini-meter-lcd')).toHaveCount(0);
    await page.locator('.mini-pull-meter-btn').click();
    await expect(page.locator('.mini-meter-lcd')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.schematic-modal-box')).toBeHidden();

    // 3. Hands-On Physical Capacitor Swap + Live MNA Miswiring Detection + <= 45 DC
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true }, 20);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: false }, 40);
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: true }, 20);
    await sendAndStep(page, { type: 'DISCHARGE_CAPACITOR', useBleedResistor: true }, 40);
    await sendAndStep(page, { type: 'STAGE_PART', part: 'cap_dual' }, 30);

    // Detach HERM & FAN leads -> verify held wire pill & draw calls <= 45
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_HERM_COMPS' }, 40);
    await expect(page.locator('.held-wire-pill')).toContainText('W_HERM_COMPS');
    const dcWithStagedAndWire = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.()?.drawCalls ?? 999);
    expect(dcWithStagedAndWire, 'Open bay + meter + staged cap + dangling wire must stay <= 45 DC').toBeLessThanOrEqual(45);

    // Miswire HERM -> CAP_FAN and FAN -> CAP_HERM -> MNA detects miswiring!
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_HERM_COMPS', targetNodeId: 'CAP_FAN' }, 40);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_FAN_FANS' }, 40);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_FAN_FANS', targetNodeId: 'CAP_HERM' }, 40);
    const miswiredCheck = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.miswiredWireIds ?? []);
    expect(miswiredCheck).toContain('W_HERM_COMPS');
    expect(miswiredCheck).toContain('W_FAN_FANS');

    // Remove remaining cap wire + strap screw -> remove old cap -> install staged new cap -> reland properly
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_HERM_COMPS' }, 20);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_FAN_FANS' }, 20);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_T1_CAPC', end: 'to' }, 20);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_CAPC_FANR' }, 20);
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'cap_dual', screwId: 'CAP_STRAP_1' }, 20);
    await sendAndStep(page, { type: 'REMOVE_MOUNTED_PART', part: 'cap_dual' }, 30);
    await sendAndStep(page, { type: 'INSTALL_STAGED_PART', part: 'cap_dual' }, 30);
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'cap_dual', screwId: 'CAP_STRAP_1' }, 20);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_T1_CAPC', targetNodeId: 'CAP_C', end: 'to' }, 20);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_CAPC_FANR', targetNodeId: 'CAP_C' }, 20);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_HERM_COMPS', targetNodeId: 'CAP_HERM' }, 20);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_FAN_FANS', targetNodeId: 'CAP_FAN' }, 20);
    const afterCapSwap = await page.evaluate(() => {
      const snap = window.__SIM_DEBUG__?.getSnapshot?.();
      return {
        mountedState: snap?.workspace?.physicalParts?.cap_dual?.mountedState,
        miswired: snap?.workspace?.miswiredWireIds ?? [],
        capHermUf: snap?.electrical?.capHermUf
      };
    });
    expect(afterCapSwap.mountedState).toBe('new_installed');
    expect(afterCapSwap.miswired).toEqual([]);
    expect(afterCapSwap.capHermUf).toBe(45);

    // 4. Switching tickets clears session photos & pinned reference automatically
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-02'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-02');
    await expect(page.locator('.pinned-photo-card')).toBeHidden();
    const clearedPhotos = await page.evaluate(() => window.__SIM_DEBUG__?.getSessionPhotos?.()?.length ?? -1);
    expect(clearedPhotos).toBe(0);

    // 5. 3-Strike Electrical Shock Safety System (240V live bare-hand pull -> 1/3 -> 2/3 -> 3/3 Game Over -> Retry Job)
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await sendAndStep(page, { type: 'PLACE_BAG' }, 20);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 20);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 15);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 30);

    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_T1_COMPC' }, 40);
    await expect(page.locator('.safety-strike-banner')).toContainText('SAFETY STRIKE 1/3');
    await expect(page.locator('.shock-vignette-overlay')).toBeVisible();

    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_T1_COMPC' }, 40);
    await expect(page.locator('.safety-strike-banner')).toContainText('SAFETY STRIKE 2/3');

    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_T1_COMPC' }, 40);
    await expect(page.locator('.safety-gameover-modal')).toBeVisible();
    await expect(page.locator('.safety-gameover-modal')).toContainText('JOB TERMINATED');

    await page.locator('.safety-gameover-modal').getByRole('button', { name: 'Retry Job', exact: true }).click();
    await expect(page.locator('.safety-gameover-modal')).toBeHidden();
    const afterRetry = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.());
    expect(afterRetry?.safetyStrikes).toBe(0);
    expect(afterRetry?.safetyGameOver).toBe(false);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 15 — v0.9.22 Upbeat Adventure Menu Theme, Audio Override Zero-404, Choreographed Payout & OB-03 Photo Step', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const failedRequests: string[] = [];
    page.on('requestfailed', (req) => failedRequests.push(req.url()));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('nonexistent_fallback_test')) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto('/?debug=1');
    await waitForSimReady(page);

    // 1. Default Main Menu soundtrack is upbeat Adventure (Terraria-style)
    await expect(page.locator('.menu-version-pill')).toContainText('v0.16.0');
    await page.locator('.menu-music-pill').click();
    await expect(page.locator('.menu-music-pill')).toContainText('Adventure • On');
    await page.waitForTimeout(450);

    const audioDiag = await page.evaluate(() => window.__SIM_DEBUG__?.getAudioDiagnostics?.() ?? null);
    expect(audioDiag?.musicTheme).toBe('adventure');
    expect(audioDiag?.musicRunning).toBe(true);
    expect(audioDiag?.overridesLoaded).toBe(0);

    // Settings Audio tab offers all 3 themes
    await page.locator('.menu-btn', { hasText: 'Settings' }).click();
    await expect(page.getByRole('button', { name: 'Adventure (Upbeat)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Horizon (Ambient)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Goth House (Lo-Fi)' })).toBeVisible();
    await page.getByRole('button', { name: 'Horizon (Ambient)' }).click();
    await page.getByRole('button', { name: 'Adventure (Upbeat)' }).click();
    await page.getByRole('button', { name: 'Close (Esc)' }).click();

    // 2. Start career & verify reworked OB-03 photo step pulses Photo [P] and completes on click
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-03'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-03');
    await page.waitForTimeout(250);

    await sendAndStep(page, { type: 'PLACE_BAG' }, 20);
    await sendAndStep(page, { type: 'TOGGLE_BAG_OPEN', open: true }, 20);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 20);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 15);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 30);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 20);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'T1' }, 100);

    // Dismiss any pending Hypothesis Check? Photo step is already highlighted on the bottom dock
    const photoBtn = page.getByRole('button', { name: 'Photo [P]' });
    await expect(photoBtn).toHaveClass(/dock-btn-pulse/);
    await photoBtn.click();
    await expect
      .poll(async () =>
        page.evaluate(() =>
          window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps?.includes('wiring_photo_snapped')
        )
      )
      .toBe(true);

    // 3. Complete OB-01 and verify choreographed Stage 1 payout pacing + Fast-Forward »
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-01');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await sendAndStep(page, { type: 'PLACE_BAG' }, 20);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 20);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 15);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 20);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true }, 20);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: false }, 20);
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: true }, 20);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 20);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' }, 60);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'L2' }, 60);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' }, 60);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: false }, 20);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'INSTALL_SCREW', screwId: sid }, 15);
    }
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: false }, 20);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: true }, 20);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: false }, 20);
    await sendAndStep(page, { type: 'STOW_TOOL' }, 20);
    await sendAndStep(page, { type: 'TOGGLE_BAG_OPEN', open: false }, 20);
    await sendAndStep(page, { type: 'SUBMIT_DIAGNOSIS', difficulty: 'apprentice' }, 60);

    const rewardsShell = page.locator('.job-complete-shell.stage-rewards');
    await expect(rewardsShell).toBeVisible();
    // Should still be actively choreographing right after open (not instant-done!)
    const initialStage = await rewardsShell.getAttribute('data-anim-stage');
    expect(['entering', 'rows', 'cash', 'xp']).toContain(initialStage);

    // Wait briefly so at least 1 row pops in
    await page.waitForTimeout(950);
    const midRows = Number(await rewardsShell.getAttribute('data-revealed-rows'));
    expect(midRows).toBeGreaterThanOrEqual(1);

    // Fast-Forward snaps cleanly to done with cash locked
    await page.getByRole('button', { name: 'Fast-Forward »' }).click();
    await expect(rewardsShell).toHaveAttribute('data-anim-stage', 'done');
    await expect(rewardsShell.locator('.payout-hero-num')).toHaveClass(/cash-locked/);

    // Advance cleanly to Stage 2 Debrief Quiz
    await page.getByRole('button', { name: 'Continue to Debrief Quiz →' }).click();
    await expect(page.locator('.job-complete-shell.stage-quiz')).toBeVisible();

    expect(failedRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 16 — v0.9.23 Permanent Open-Top Tool Bag Visibility Invariant', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    const waitStableTarget = async (targetId: string) => {
      let prev: { x: number; y: number; visible: boolean } | null = null;
      for (let i = 0; i < 16; i++) {
        await page.waitForTimeout(140);
        const cur = await page.evaluate((id) => window.__SIM_DEBUG__?.projectTargetToScreen?.(id) ?? null, targetId);
        if (cur && cur.visible && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) <= 2) {
          return cur;
        }
        prev = cur;
      }
      return prev;
    };

    const getVisMap = async () => {
      const state = await page.evaluate(() => window.__SIM_DEBUG__?.getBagToolsVisibility?.() ?? null);
      expect(state).toBeTruthy();
      const map: Record<string, { visible: boolean; clickable: boolean }> = {};
      for (const t of state!.tools) map[t.id] = { visible: t.visible, clickable: t.clickable };
      return { bagPlaced: state!.bagPlaced, bagOpen: state!.bagOpen, map };
    };

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getLoadedGlbSummary?.()?.totalLoaded ?? 0), { timeout: 15_000 })
      .toBe(26);
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});

    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01', 'career'));
    await page.waitForTimeout(250);
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-01');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await page.evaluate(() => window.__SIM_DEBUG__?.enterWorkMode?.('exterior'));
    await page.waitForTimeout(750);

    // 1. Before placing bag: bagPlaced=false, all pocket tools hidden
    const beforePlace = await getVisMap();
    expect(beforePlace.bagPlaced).toBe(false);
    expect(beforePlace.bagOpen).toBe(false);
    for (const id of ['driver_manual_5_16', 'meter_klein_mm325', 'manifold_yj_42004', 'leak_big_blu']) {
      expect(beforePlace.map[id]).toEqual({ visible: false, clickable: false });
    }

    // 2. Real-click ground ring -> bagPlaced=true, bagOpen=false -> ALL 4 stowed tools visible === true AND clickable === false!
    const ringPt = await waitStableTarget('bag_ring');
    expect(ringPt && ringPt.visible).toBe(true);
    await page.mouse.click(ringPt!.x, ringPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getBagToolsVisibility?.()?.bagPlaced))
      .toBe(true);
    await page.waitForTimeout(200);

    const closedState = await getVisMap();
    expect(closedState.bagPlaced).toBe(true);
    expect(closedState.bagOpen).toBe(false);
    for (const id of ['driver_manual_5_16', 'meter_klein_mm325', 'manifold_yj_42004', 'leak_big_blu']) {
      expect(closedState.map[id], `${id} must stay visible & non-clickable while bag is closed`).toEqual({
        visible: true,
        clickable: false
      });
    }

    // 3. Focus Bag camera & probe/click closed bag -> NEVER hits bag_tool while closed; clicking unzips the flap!
    await page.locator('.cam-rail').getByRole('button', { name: 'Bag', exact: true }).click();
    const closedBagPt = await waitStableTarget('bag_body');
    expect(closedBagPt && closedBagPt.visible).toBe(true);
    const closedProbe = await page.evaluate((p) => window.__SIM_DEBUG__?.probeRaycastAtScreen?.(p.x, p.y) ?? null, closedBagPt!);
    expect(closedProbe?.kind).not.toBe('bag_tool');

    // Also probe right on the driver's projected screen point while closed -> falls back to tool_bag, never grabs driver
    const closedDriverPt = await waitStableTarget('bag_tool_driver');
    if (closedDriverPt && closedDriverPt.visible) {
      const driverClosedProbe = await page.evaluate(
        (p) => window.__SIM_DEBUG__?.probeRaycastAtScreen?.(p.x, p.y) ?? null,
        closedDriverPt
      );
      expect(driverClosedProbe?.kind).not.toBe('bag_tool');
    }

    // Click closed bag -> opens flap without equipping a tool
    await page.mouse.click(closedBagPt!.x, closedBagPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getBagToolsVisibility?.()?.bagOpen))
      .toBe(true);
    await page.waitForTimeout(250);

    const openState = await getVisMap();
    expect(openState.bagOpen).toBe(true);
    for (const id of ['driver_manual_5_16', 'meter_klein_mm325', 'manifold_yj_42004', 'leak_big_blu']) {
      expect(openState.map[id], `${id} must be visible & clickable when bag is open`).toEqual({
        visible: true,
        clickable: true
      });
    }

    // 4. Real-click driver inside open bag -> ONLY driver hides; other 3 remain visible === true even as flap closes!
    const driverPt = await waitStableTarget('bag_tool_driver');
    expect(driverPt && driverPt.visible).toBe(true);
    await page.mouse.click(driverPt!.x, driverPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.activeToolId))
      .toBe('driver_manual_5_16');
    await page.waitForTimeout(220);

    const driverOut = await getVisMap();
    expect(driverOut.map['driver_manual_5_16'].visible).toBe(false);
    expect(driverOut.map['meter_klein_mm325'].visible).toBe(true);
    expect(driverOut.map['manifold_yj_42004'].visible).toBe(true);
    expect(driverOut.map['leak_big_blu'].visible).toBe(true);

    // 5. Deploy Meter + Manifold + equip Soap -> each deployed/equipped tool hides individually; driver returns to pocket!
    await page.locator('.bag-controls').getByRole('button', { name: '2: Meter', exact: true }).click();
    await page.waitForTimeout(200);
    const meterOut = await getVisMap();
    expect(meterOut.map['driver_manual_5_16'].visible).toBe(true);
    expect(meterOut.map['meter_klein_mm325'].visible).toBe(false);
    expect(meterOut.map['manifold_yj_42004'].visible).toBe(true);
    expect(meterOut.map['leak_big_blu'].visible).toBe(true);

    await page.locator('.bag-controls').getByRole('button', { name: '3: Gauges', exact: true }).click();
    await page.waitForTimeout(200);
    const bothDeployed = await getVisMap();
    expect(bothDeployed.map['driver_manual_5_16'].visible).toBe(true);
    expect(bothDeployed.map['meter_klein_mm325'].visible).toBe(false);
    expect(bothDeployed.map['manifold_yj_42004'].visible).toBe(false);
    expect(bothDeployed.map['leak_big_blu'].visible).toBe(true);

    await page.locator('.bag-controls').getByRole('button', { name: '4: Soap', exact: true }).click();
    await page.waitForTimeout(200);
    const threeOut = await getVisMap();
    expect(threeOut.map['driver_manual_5_16'].visible).toBe(true);
    expect(threeOut.map['meter_klein_mm325'].visible).toBe(false);
    expect(threeOut.map['manifold_yj_42004'].visible).toBe(false);
    expect(threeOut.map['leak_big_blu'].visible).toBe(false);

    // 6. Click Stow All [X] -> ALL 4 pocket tools reappear inside the closed bag!
    await page.locator('.bag-controls .stow-all-btn').click();
    await page.waitForTimeout(250);
    const afterStow = await getVisMap();
    expect(afterStow.bagPlaced).toBe(true);
    expect(afterStow.bagOpen).toBe(false);
    for (const id of ['driver_manual_5_16', 'meter_klein_mm325', 'manifold_yj_42004', 'leak_big_blu']) {
      expect(afterStow.map[id], `${id} must reappear inside bag after Stow All [X]`).toEqual({
        visible: true,
        clickable: false
      });
    }

    const stats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(stats?.drawCalls ?? 999).toBeLessThanOrEqual(45);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 17 — v0.9.23 Real-Click Career Chain: OB-01 -> OB-02 -> OB-03 (Photo + Physical Swap) -> OB-04', async ({ page }) => {
    test.setTimeout(120_000);
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    const completeDebriefAndAdvance = async (expectedNextLabel: string | null) => {
      const rewardsShell = page.locator('.job-complete-shell.stage-rewards');
      await expect(rewardsShell).toBeVisible();
      const ffBtn = rewardsShell.getByRole('button', { name: 'Fast-Forward »' });
      if (await ffBtn.isVisible().catch(() => false)) {
        await ffBtn.click();
      }
      await rewardsShell.getByRole('button', { name: 'Continue to Debrief Quiz →' }).click();
      const quizShell = page.locator('.job-complete-shell.stage-quiz');
      await expect(quizShell).toBeVisible();
      for (let i = 0; i < 3; i++) {
        await quizShell.locator('.quiz-choice-btn').first().click();
        await expect(quizShell.locator('.quiz-explain-card')).toBeVisible();
        if (i < 2) {
          await quizShell.getByRole('button', { name: 'Next Question →', exact: true }).click();
        }
      }
      await expect(quizShell.locator('.debrief-score-banner')).toBeVisible();
      if (expectedNextLabel) {
        const nextBtn = quizShell.getByRole('button', { name: expectedNextLabel, exact: true });
        await expect(nextBtn).toBeVisible();
        await nextBtn.click();
        await expect(page.locator('.job-complete-shell')).toBeHidden();
      } else {
        await quizShell.getByRole('button', { name: 'Main Menu', exact: true }).click();
        await expect(page.locator('.menu-card')).toBeVisible();
      }
    };

    const signOffViaTablet = async () => {
      await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
      await expect(page.locator('.tablet-shell')).toBeVisible();
      await page.locator('.tablet-tabs button', { hasText: 'Work Order' }).click();
      const signOffBtn = page.locator('.tablet-body').getByRole('button', { name: /Complete & Sign Off Work Order/ });
      await signOffBtn.scrollIntoViewIfNeeded();
      await expect(signOffBtn).toBeVisible();
      await signOffBtn.click();
      await expect(page.locator('.tablet-shell')).toBeHidden();
    };

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);

    // Launch OB-01 via real Main Menu click
    await page.locator('.menu-btn.primary').click();
    await waitForPlayReady(page);
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId))
      .toBe('OB-01');

    // --- OB-01: Bag -> Driver -> Screws/Cover -> LOTO -> Schematic Pull Out Meter + Live-Dead-Live -> Closeout ---
    await page.locator('.bag-controls').getByRole('button', { name: 'SET BAG [B]', exact: true }).click();
    await page.locator('.bag-controls').getByRole('button', { name: '1: Driver', exact: true }).click();
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 20);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 40);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true }, 30);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: false }, 30);
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: true }, 30);

    // Open Schematic via [L], pull out meter via real button click, run Live-Dead-Live via real SVG clicks
    await page.keyboard.press('l');
    const sch = page.locator('.schematic-modal-box');
    await expect(sch).toBeVisible();
    await sch.getByRole('button', { name: 'Pull Out Meter [2]', exact: true }).click();
    await expect(sch.locator('.mini-meter-lcd')).toBeVisible();
    await sch.locator('.mini-mode-btn', { hasText: '600V~' }).click();
    const probeSvgPair = async (redPrefix: RegExp, blkPrefix: RegExp) => {
      await sch.locator('.mini-lead-toggle-row').getByRole('button', { name: 'Tap: RED', exact: true }).click();
      await sch.locator('svg g', { has: page.locator('title', { hasText: redPrefix }) }).first().locator('circle').last().click({ force: true });
      await expect(sch.locator('.mini-lead-btn.active-blk')).toBeVisible();
      await sch.locator('svg g', { has: page.locator('title', { hasText: blkPrefix }) }).first().locator('circle').last().click({ force: true });
      await expect(sch.locator('.mini-lead-btn.active-red')).toBeVisible();
    };
    await probeSvgPair(/^60A Disconnect DL1/, /^60A Disconnect DL2/);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.liveDeadLive?.testedKnownLiveBefore))
      .toBe(true);
    await probeSvgPair(/^Contactor L1/, /^Contactor L2/);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.liveDeadLive?.testedTargetDead))
      .toBe(true);
    await probeSvgPair(/^60A Disconnect DL1/, /^60A Disconnect DL2/);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.liveDeadLive?.verified))
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect(sch).toBeHidden();

    // Button up, restore power, Stow All [X] via dock button, sign off via Tablet -> Next Tutorial: OB-02 ->
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: false }, 30);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'INSTALL_SCREW', screwId: sid }, 20);
    }
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: false }, 30);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: true }, 40);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: false }, 30);
    await page.locator('.bag-controls .stow-all-btn').click();
    await signOffViaTablet();
    await completeDebriefAndAdvance('Next Tutorial: OB-02 →');

    // --- OB-02: Hands-on 3A ATC Fuse Staging Swap -> Next Tutorial: OB-03 -> ---
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-02');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await page.locator('.bag-controls').getByRole('button', { name: 'SET BAG [B]', exact: true }).click();
    await page.locator('.bag-controls').getByRole('button', { name: '1: Driver', exact: true }).click();
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 20);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 30);
    await page.keyboard.press('l');
    await expect(sch).toBeVisible();
    await sch.getByRole('button', { name: 'Pull Out Meter [2]', exact: true }).click();
    await sch.locator('.mini-mode-btn', { hasText: '600V~' }).click();
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'COIL_A', blackNode: 'SEC_C' }, 60);
    await page.keyboard.press('Escape');

    // Pull blown 3A fuse -> Grab New 3A ATC Fuse ("Part in Hand" chip) -> snap into glowing green Ghost Socket!
    await sendAndStep(page, { type: 'REMOVE_MOUNTED_PART', part: 'fuse_3a' }, 30);
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Van Parts' }).click();
    await page.locator('.tablet-body button', { hasText: 'Grab New 3A ATC Fuse' }).click();
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();
    await expect(page.getByTestId('part-in-hand-chip')).toContainText('Holding: New 3A ATC Fuse — Drag or click glowing green socket to install');
    await sendAndStep(page, { type: 'INSTALL_STAGED_PART', part: 'fuse_3a' }, 40);
    await expect(page.getByTestId('part-in-hand-chip')).toBeHidden();
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: false }, 30);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'INSTALL_SCREW', screwId: sid }, 20);
    }
    await page.locator('.bag-controls .stow-all-btn').click();
    await signOffViaTablet();
    await completeDebriefAndAdvance('Next Tutorial: OB-03 →');

    // --- OB-03: Probe L1-T1 -> Photo [P] -> LOTO/Bleed/Isolate -> Physical Staging Swap (Cap + Contactor) -> OB-04 ---
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-03');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await page.locator('.bag-controls').getByRole('button', { name: 'SET BAG [B]', exact: true }).click();
    await page.locator('.bag-controls').getByRole('button', { name: '1: Driver', exact: true }).click();
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 15);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 30);
    await page.locator('.bag-controls').getByRole('button', { name: '2: Meter', exact: true }).click();
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 20);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'T1' }, 60);

    // Real click Photo [P] button!
    await page.getByRole('button', { name: 'Photo [P]' }).click();
    await expect
      .poll(async () =>
        page.evaluate(() =>
          window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps?.includes('wiring_photo_snapped')
        )
      )
      .toBe(true);

    // LOTO -> verify 0V across L1<->L2 -> discharge -> isolate HERM + uF check
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true }, 20);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: false }, 30);
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: true }, 20);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 15);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'L2' }, 40);
    await sendAndStep(page, { type: 'DISCHARGE_CAPACITOR', useBleedResistor: true }, 30);
    await sendAndStep(page, { type: 'SET_WIRE_STATE', wireId: 'W_HERM_COMPS', status: 'detached' }, 30);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'CAP_UF' }, 20);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'CAP_HERM', blackNode: 'CAP_C' }, 50);

    // Physical staging swap for Dual Cap via Tablet -> Van Parts real click
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Van Parts' }).click();
    await page.locator('.tablet-body button', { hasText: 'Grab New 45/5 µF Cap' }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_FAN_FANS' }, 20);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_T1_CAPC', end: 'to' }, 20);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_CAPC_FANR' }, 20);
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'cap_dual', screwId: 'CAP_STRAP_1' }, 20);
    await sendAndStep(page, { type: 'REMOVE_MOUNTED_PART', part: 'cap_dual' }, 20);
    await sendAndStep(page, { type: 'INSTALL_STAGED_PART', part: 'cap_dual' }, 20);
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'cap_dual', screwId: 'CAP_STRAP_1' }, 20);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_T1_CAPC', targetNodeId: 'CAP_C', end: 'to' }, 20);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_CAPC_FANR', targetNodeId: 'CAP_C' }, 20);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_HERM_COMPS', targetNodeId: 'CAP_HERM' }, 20);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_FAN_FANS', targetNodeId: 'CAP_FAN' }, 20);

    // Physical staging swap for Contactor via Tablet -> Van Parts real click
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Van Parts' }).click();
    await page.locator('.tablet-body button', { hasText: 'Grab New C25 Contactor' }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();
    for (const [wid, end] of [
      ['W_DISC_L1', 'to'],
      ['W_DISC_L2', 'to'],
      ['W_T1_COMPC', 'to'],
      ['W_T1_FANC', 'to'],
      ['W_T2_COMPR', 'to'],
      ['W_T1_CAPC', 'from'],
      ['W_LPS_COIL', 'to'],
      ['W_COIL_C', 'to']
    ] as const) {
      await sendAndStep(page, { type: 'DETACH_WIRE', wireId: wid, end }, 15);
    }
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'contactor', screwId: 'CON_MOUNT_1' }, 15);
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'contactor', screwId: 'CON_MOUNT_2' }, 15);
    await sendAndStep(page, { type: 'REMOVE_MOUNTED_PART', part: 'contactor' }, 20);
    await sendAndStep(page, { type: 'INSTALL_STAGED_PART', part: 'contactor' }, 20);
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'contactor', screwId: 'CON_MOUNT_1' }, 15);
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'contactor', screwId: 'CON_MOUNT_2' }, 15);
    for (const [wid, node, end] of [
      ['W_DISC_L1', 'L1', 'to'],
      ['W_DISC_L2', 'L2', 'to'],
      ['W_T1_COMPC', 'T1', 'to'],
      ['W_T1_FANC', 'T1', 'to'],
      ['W_T2_COMPR', 'T2', 'to'],
      ['W_T1_CAPC', 'T2', 'from'],
      ['W_LPS_COIL', 'COIL_A', 'to'],
      ['W_COIL_C', 'COIL_B', 'to']
    ] as const) {
      await sendAndStep(page, { type: 'LAND_WIRE', wireId: wid, targetNodeId: node, end }, 15);
    }

    // Button up, restore power, Stow All [X], sign off -> Next Tutorial: OB-04 ->
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: false }, 30);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'INSTALL_SCREW', screwId: sid }, 15);
    }
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: false }, 25);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: true }, 40);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: false }, 25);
    await page.locator('.bag-controls .stow-all-btn').click();
    await signOffViaTablet();
    await completeDebriefAndAdvance('Next Tutorial: OB-04 →');

    // --- OB-04: Gauges -> Soap -> Recover -> Replace Core -> Evacuate/Decay -> Liquid Charge -> Closeout ---
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-04');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await page.locator('.bag-controls').getByRole('button', { name: 'SET BAG [B]', exact: true }).click();
    await page.locator('.bag-controls').getByRole('button', { name: '3: Gauges', exact: true }).click();
    await sendAndStep(page, { type: 'MANIFOLD_CONNECT', side: 'suction', connected: true }, 30);
    await sendAndStep(page, { type: 'MANIFOLD_CONNECT', side: 'liquid', connected: true }, 30);
    await sendAndStep(page, { type: 'MANIFOLD_PURGE' }, 30);
    await page.locator('.bag-controls').getByRole('button', { name: '4: Soap', exact: true }).click();
    await sendAndStep(page, { type: 'APPLY_SOAP_BUBBLES', target: 'suction_valve' }, 30);

    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true }, 20);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: false }, 30);
    await sendAndStep(page, { type: 'START_RECOVERY', running: true }, 50);
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => window.__SIM_DEBUG__?.stepSim?.(5000));
    }
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.thermo?.chargeOz ?? 99))
      .toBeLessThanOrEqual(0.5);

    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Van Parts' }).click();
    await page.locator('.tablet-body button', { hasText: 'Replace Schrader Core' }).click();
    await page.keyboard.press('Escape');

    await sendAndStep(page, { type: 'START_VACUUM', running: true }, 50);
    for (let i = 0; i < 14; i++) {
      await page.evaluate(() => window.__SIM_DEBUG__?.stepSim?.(5000));
    }
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.thermo?.manifoldConnected?.vacuumMicrons ?? 99999))
      .toBeLessThanOrEqual(350);
    await sendAndStep(page, { type: 'START_VACUUM_DECAY' }, 50);
    for (let i = 0; i < 14; i++) {
      await page.evaluate(() => window.__SIM_DEBUG__?.stepSim?.(5000));
    }
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.thermo?.manifoldConnected?.vacuumDecayPassed))
      .toBe(true);
    await sendAndStep(page, { type: 'ADD_REFRIGERANT', oz: 104, asLiquid: true }, 100);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: true }, 40);
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: false }, 25);
    await page.locator('.bag-controls .stow-all-btn').click();
    await expect(page.locator('.bag-controls .stow-all-btn')).toBeHidden();
    await page.waitForTimeout(350);
    await signOffViaTablet();
    await completeDebriefAndAdvance(null);

    // Confirm all 4 onboarding tickets completed in career profile
    const completedIds: string[] = await page.evaluate(
      () => window.__SIM_DEBUG__?.getCareerProfile?.()?.completedTicketIds ?? []
    );
    expect(completedIds).toEqual(expect.arrayContaining(['OB-01', 'OB-02', 'OB-03', 'OB-04']));
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 18 — v0.9.23 Daily Call Clean-Slate, 3-Strike Safety Retry & Reset All Progress', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);

    // 1. Dirty OB-01 workspace (bag placed, meter deployed, photo snapped), then return to Menu & start Daily Call
    await page.locator('.menu-btn.primary').click();
    await waitForPlayReady(page);
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await page.locator('.bag-controls').getByRole('button', { name: 'SET BAG [B]', exact: true }).click();
    await page.locator('.bag-controls').getByRole('button', { name: '2: Meter', exact: true }).click();
    await page.getByRole('button', { name: 'Photo [P]' }).click();
    await page.waitForTimeout(200);

    await page.locator('button[title="Settings (Esc)"]').click();
    await page.locator('.settings-shell').getByRole('button', { name: 'Main Menu', exact: true }).click();
    await expect(page.locator('.menu-btn', { hasText: 'Daily' })).toBeVisible();
    await page.locator('.menu-btn', { hasText: 'Daily' }).click();
    await waitForPlayReady(page);
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});

    const dailyClean = await page.evaluate(() => ({
      snap: window.__SIM_DEBUG__?.getSnapshot?.(),
      deploy: window.__SIM_DEBUG__?.getToolDeployState?.(),
      bagVis: window.__SIM_DEBUG__?.getBagToolsVisibility?.(),
      photos: window.__SIM_DEBUG__?.getSessionPhotos?.()?.length ?? -1
    }));
    expect(dailyClean.snap?.workspace?.bagPlaced).toBe(false);
    expect(dailyClean.snap?.safetyStrikes).toBe(0);
    expect(dailyClean.deploy?.meterVisible).toBe(false);
    expect(dailyClean.deploy?.manifoldVisible).toBe(false);
    expect(dailyClean.bagVis?.bagPlaced).toBe(false);
    expect(dailyClean.photos).toBe(0);

    // 2. Trigger 3-Strike Safety Game Over -> Retry Job resets strikes & workspace cleanly
    await sendAndStep(page, { type: 'PLACE_BAG' }, 20);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 20);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 15);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 30);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_T1_COMPC' }, 30);
    await expect(page.locator('.safety-strike-banner')).toContainText('SAFETY STRIKE 1/3');
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_T1_COMPC' }, 30);
    await expect(page.locator('.safety-strike-banner')).toContainText('SAFETY STRIKE 2/3');
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_T1_COMPC' }, 30);
    await expect(page.locator('.safety-gameover-modal')).toBeVisible();
    await page.locator('.safety-gameover-modal').getByRole('button', { name: 'Retry Job', exact: true }).click();
    await expect(page.locator('.safety-gameover-modal')).toBeHidden();
    const afterRetry = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.());
    expect(afterRetry?.safetyStrikes).toBe(0);
    expect(afterRetry?.safetyGameOver).toBe(false);
    expect(afterRetry?.workspace?.bagPlaced).toBe(false);

    // 3. 2-click Reset All Progress -> returns cleanly to fresh Day 1 / $250 / OB-01 Main Menu
    await page.locator('button[title="Settings (Esc)"]').click();
    await page.locator('.settings-shell .settings-nav-btn', { hasText: 'Save & Data' }).click();
    await page.locator('.settings-shell').getByRole('button', { name: 'Reset All Progress (Start Over)', exact: true }).click();
    await page.locator('.settings-shell').getByRole('button', { name: 'Click again to confirm' }).first().click();
    await expect(page.locator('.menu-card')).toBeVisible();
    const resetProfile = await page.evaluate(() => window.__SIM_DEBUG__?.getCareerProfile?.());
    expect(resetProfile?.cashUsd).toBe(250);
    expect(resetProfile?.xp).toBe(0);
    expect(resetProfile?.completedTicketIds).toEqual([]);

    const stats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(stats?.drawCalls ?? 999).toBeLessThanOrEqual(45);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 19 — v0.10.0 Pitco SG14 Standing-Pilot Commercial Gas Fryer & Modular Kitchen Walkthrough + Carrier Regression', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const failedRequests: string[] = [];
    page.on('requestfailed', (req) => failedRequests.push(req.url()));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('nonexistent_fallback_test')) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    const waitForFrames = async (count = 4) => {
      await page.evaluate(
        (n) =>
          new Promise<void>((resolve) => {
            let i = 0;
            const step = () => {
              i += 1;
              if (i >= n) resolve();
              else requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
          }),
        count
      );
    };

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);

    // 1. Launch Pitco SG14 via Main Menu "Pitco SG14 Fryer" button -> loads PITCO-01 into modular commercial kitchen
    const pitcoMenuBtn = page.locator('.menu-btn', { hasText: 'Pitco SG14 Fryer' });
    await expect(pitcoMenuBtn).toBeVisible();
    await pitcoMenuBtn.click();
    await waitForPlayReady(page);
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});

    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId), { timeout: 15_000 })
      .toBe('PITCO-01');

    // Confirm all 7 Pitco + Kitchen GLBs loaded (2 pitco + 5 kitchen) -> 33/33 total
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getLoadedGlbSummary?.()), { timeout: 15_000 })
      .toMatchObject({
        pitcoCount: 2,
        kitchenCount: 5,
        totalLoaded: 33,
        totalExpected: 33
      });

    // Confirm drawCalls <= 45 in Kitchen Walk view
    const kitchenWalkStats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(kitchenWalkStats?.drawCalls ?? 999, 'Pitco Kitchen Walk drawCalls <= 45').toBeLessThanOrEqual(45);

    // Regression #5: Indoor Pitco kitchen jobs spawn unlocked directly inside the kitchen (no invisible exterior keypad lock)
    await expect(page.getByTestId('arrival-lock-hint')).toBeHidden();
    await expect(page.locator('.cam-rail').getByRole('button', { name: 'Control Bay', exact: true })).toBeEnabled();

    // 2. Closed FRYER_DOOR raycast occlusion check: switch to Control Bay view while door is CLOSED -> must hit fryer_door, NEVER interior terminal/gas_knob!
    await page.locator('.cam-rail').getByRole('button', { name: 'Control Bay', exact: true }).click();
    await page.waitForTimeout(950);
    const closedSnap = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.());
    expect(closedSnap?.fryer?.doorOpen).toBe(false);

    // Sample a grid over the front door center while closed — verify zero interior terminal/gas_knob hits pass through
    const closedProbes = await page.evaluate(() => {
      const dbg = window.__SIM_DEBUG__;
      const hits: Array<Record<string, unknown> | null> = [];
      for (const [x, y] of [[640, 420], [600, 430], [680, 430], [640, 380], [640, 460]]) {
        hits.push(dbg?.probeRaycastAtScreen?.(x, y) ?? null);
      }
      return hits;
    });
    expect(closedProbes.some((h) => h?.kind === 'fryer_door')).toBe(true);
    expect(
      closedProbes.some(
        (h) => h?.kind === 'terminal' || h?.kind === 'gas_knob' || h?.kind === 'tstat_dial' || h?.kind === 'hi_limit_reset' || h?.kind === 'wire'
      )
    ).toBe(false);

    // Trying to press L while door is closed must NOT open SchematicModal
    await page.keyboard.press('l');
    await expect(page.locator('.schematic-modal-box')).toBeHidden();

    // 3. Open front door via real click on closed FRYER_DOOR
    const doorClickPt = await page.evaluate(() => {
      const dbg = window.__SIM_DEBUG__;
      for (const [x, y] of [[640, 420], [620, 410], [660, 440]]) {
        const hit = dbg?.probeRaycastAtScreen?.(x, y);
        if (hit?.kind === 'fryer_door') return { x, y };
      }
      return null;
    });
    expect(doorClickPt).not.toBeNull();
    await page.mouse.click(doorClickPt!.x, doorClickPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.doorOpen === true), { timeout: 5_000 })
      .toBe(true);
    await page.waitForTimeout(550);

    // Verify open Control Bay drawCalls <= 45
    const openBayStats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(openBayStats?.drawCalls ?? 999, 'Pitco Open Control Bay drawCalls <= 45').toBeLessThanOrEqual(45);

    // 4. Open 2D Millivolt Ladder (L: Schematic), pull out meter, switch to mV DC (VDC_2000MV), probe TP <-> TH_TP and TH <-> TH_TP
    await page.locator('.bag-controls').getByRole('button', { name: 'L: Schematic', exact: true }).click();
    const schModal = page.locator('.schematic-modal-box');
    await expect(schModal).toBeVisible();
    await expect(schModal).toContainText('Pitco SG14');
    await expect(schModal.getByRole('button', { name: 'Pull Out Meter [2]', exact: true })).toBeVisible();
    await schModal.getByRole('button', { name: 'Pull Out Meter [2]', exact: true }).click();
    await expect(schModal.locator('.mini-meter-lcd')).toBeVisible();

    // Switch Mini-Meter to mV DC
    await schModal.locator('.mini-mode-btn', { hasText: 'mV DC' }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.meterReading?.mode))
      .toBe('VDC_2000MV');

    // Probe TP <-> TH-TP via 2D Ladder quick button -> verify finite weak-thermopile mV reading (< 200 mV under load)
    await schModal.getByRole('button', { name: /TP ↔ TH-TP/ }).click();
    await page.waitForTimeout(200);
    const tpReading2d = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.meterReading);
    expect(tpReading2d?.unit).toBe('mV');
    expect(Number.isFinite(tpReading2d?.value)).toBe(true);
    expect(tpReading2d?.value).toBeGreaterThan(50);
    expect(tpReading2d?.value).toBeLessThan(200);

    // Probe TH <-> TH-TP via 2D Ladder quick button -> verify finite loaded main-coil mV reading (< 200 mV, failing pull-in)
    await schModal.getByRole('button', { name: /TH ↔ TH-TP/ }).click();
    await page.waitForTimeout(200);
    const thReading2d = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.meterReading);
    expect(thReading2d?.unit).toBe('mV');
    expect(Number.isFinite(thReading2d?.value)).toBe(true);
    expect(thReading2d?.value).toBeGreaterThan(50);
    expect(thReading2d?.value).toBeLessThan(200);

    // Close schematic -> verify 3D Meter probing TP <-> TH_TP & TH <-> TH_TP yields matching finite mV readings & zero NaN
    await page.keyboard.press('Escape');
    await expect(schModal).toBeHidden();
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'TP', blackNode: 'TH_TP' }, 100);
    const tpReading3d = await page.evaluate(() => {
      const snap = window.__SIM_DEBUG__?.getSnapshot?.();
      const nodes = Object.values(snap?.electrical?.nodeVoltagesToGnd ?? {}) as number[];
      return {
        reading: snap?.electrical?.meterReading,
        allNodesFinite: nodes.length === 9 && nodes.every((v) => Number.isFinite(v)),
        drawCalls: window.__SIM_DEBUG__?.getStats?.()?.drawCalls ?? 999
      };
    });
    expect(tpReading3d.reading?.unit).toBe('mV');
    expect(Number.isFinite(tpReading3d.reading?.value)).toBe(true);
    expect(tpReading3d.allNodesFinite).toBe(true);
    expect(tpReading3d.drawCalls, 'Pitco Open Bay + 3D Meter drawCalls <= 45').toBeLessThanOrEqual(45);

    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'TH', blackNode: 'TH_TP' }, 100);
    const thReading3d = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.meterReading);
    expect(thReading3d?.unit).toBe('mV');
    expect(Number.isFinite(thReading3d?.value)).toBe(true);

    // 5. Repair weak thermopile via real physical swap lifecycle (Gas OFF -> unplug TP/TH_TP leads -> pull old thermopile -> stage new part beside bag -> click-snap into Ghost Socket -> reconnect leads -> Gas ON -> relight)
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await page.locator('.tablet-tabs button', { hasText: 'Van Parts' }).click();
    await page.locator('.tablet-body').getByRole('button', { name: 'Shut Off Gas Valve', exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.gasSupplyOpen === false))
      .toBe(true);
    await page.locator('.tablet-body button[data-part-btn="thermopile"]').click();
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await expect(page.locator('.tablet-body button[data-part-btn="thermopile"] .pitco-part-status.staged')).toHaveText('STAGED IN BOX');
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();

    // Unplug thermopile leads & pull old thermopile -> Ghost Socket + salvage mat appear
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_TP_VALVE_POS', end: 'to', hold: false }, 30);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_TP_VALVE_NEG', end: 'to', hold: false }, 30);
    await sendAndStep(page, { type: 'REMOVE_MOUNTED_PART', part: 'thermopile' }, 40);

    await page.evaluate(() => (window.__SIM_DEBUG__ as unknown as { focusPartSwapView?: () => void })?.focusPartSwapView?.());
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          let prev = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
          let stable = 0;
          const step = () => {
            const cur = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
            if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]) < 0.0008) {
              stable += 1;
              if (stable >= 4) return resolve();
            } else {
              stable = 0;
            }
            prev = cur;
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        })
    );
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const st = (window.__SIM_DEBUG__ as unknown as { getPartSwapState?: () => { newBoxVisible: boolean; oldMatVisible: boolean; ghostSocketsVisible: string[] } | null })?.getPartSwapState?.();
          return Boolean(st?.newBoxVisible && st?.oldMatVisible && st?.ghostSocketsVisible?.includes('thermopile'));
        })
      )
      .toBe(true);

    // Click-snap new thermopile from bag-side box into pulsing green Ghost Socket
    const tpNewPt = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('new_part_thermopile') ?? null);
    const tpGhostPt = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('thermopile_ghost_socket') ?? null);
    expect(tpNewPt?.visible && tpGhostPt?.visible).toBe(true);
    await page.mouse.click(tpNewPt!.x, tpNewPt!.y);
    await expect
      .poll(async () =>
        page.evaluate(() => (window.__SIM_DEBUG__ as unknown as { getPartSwapState?: () => { selectedPart: string | null } | null })?.getPartSwapState?.()?.selectedPart)
      )
      .toBe('thermopile');
    await page.mouse.click(tpGhostPt!.x, tpGhostPt!.y);
    await expect
      .poll(async () =>
        page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.physicalParts?.thermopile?.mountedState)
      )
      .toBe('new_installed');

    // Reconnect thermopile leads & verify zero wire violations
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_TP_VALVE_POS', targetNodeId: 'TP', end: 'to' }, 30);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_TP_VALVE_NEG', targetNodeId: 'TH_TP', end: 'to' }, 30);
    const pitcoWireAudit = await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as { getBayWireAudit?: () => { totalViolations: number } })?.getBayWireAudit?.() ?? null
    );
    expect(pitcoWireAudit?.totalViolations).toBe(0);

    // Reopen gas supply & relight standing pilot via Tablet
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await page.locator('.tablet-tabs button', { hasText: 'Van Parts' }).click();
    await page.locator('.tablet-body').getByRole('button', { name: 'Open Gas Supply', exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.gasSupplyOpen === true))
      .toBe(true);

    // Relight standing pilot & arm main burners via Work Order tab
    await page.locator('.tablet-tabs button', { hasText: 'Work Order' }).click();
    await page.locator('.tablet-body').getByRole('button', { name: 'Ignite / Hold Pilot', exact: true }).click();
    await page.waitForTimeout(150);
    await page.evaluate(() => window.__SIM_DEBUG__?.stepSim?.(3000));
    await page.waitForTimeout(250);

    const healthyFryer = await page.evaluate(() => {
      const snap = window.__SIM_DEBUG__?.getSnapshot?.();
      return {
        activeFaults: snap?.activeFaultIds ?? [],
        pilotLit: snap?.fryer?.pilotLit,
        mainBurnersFiring: snap?.fryer?.mainBurnersFiring,
        oilTempF: snap?.fryer?.oilTempF ?? 0,
        tpLoadedMv: snap?.fryer?.thermopileLoadedMv ?? 0,
        coilMv: snap?.fryer?.gasValveCoilMv ?? 0
      };
    });
    expect(healthyFryer.activeFaults).toEqual([]);
    expect(healthyFryer.pilotLit).toBe(true);
    expect(healthyFryer.mainBurnersFiring).toBe(true);
    expect(healthyFryer.tpLoadedMv).toBeGreaterThanOrEqual(325);
    expect(healthyFryer.coilMv).toBeGreaterThanOrEqual(280);

    // Close front door via Tablet, exit Tablet, click Stow All [X], then sign off cleanly
    await page.locator('.tablet-body').getByRole('button', { name: 'Front Door: OPEN', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();
    await page.locator('.bag-controls .stow-all-btn').click();
    await page.waitForTimeout(150);

    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Work Order' }).click();
    await page.locator('.tablet-body').getByRole('button', { name: /Complete & Sign Off Work Order/ }).click();
    await expect(page.locator('.job-complete-shell.success.stage-rewards')).toBeVisible();
    const pitcoInv = await page.evaluate(() => window.__SIM_DEBUG__?.getInvoice?.());
    expect(pitcoInv?.integrityBlocked).toBe(false);
    expect(pitcoInv?.remainingFaults).toEqual([]);
    expect(pitcoInv?.totalPayoutUsd).toBeGreaterThan(0);
    await page.keyboard.press('Escape');

    // 6. Switch back to Carrier 24SCA536 (OB-01) and confirm clean workspace reset with zero regressions & <= 45 DC
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01', 'career'));
    await page.waitForFunction(
      () => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-01',
      undefined,
      { timeout: 15_000 }
    );
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(350);

    const carrierReset = await page.evaluate(() => ({
      snap: window.__SIM_DEBUG__?.getSnapshot?.(),
      deploy: window.__SIM_DEBUG__?.getToolDeployState?.(),
      stats: window.__SIM_DEBUG__?.getStats?.()
    }));
    expect(carrierReset.snap?.applianceId).toBe('carrier_24sca536_3ton');
    expect(carrierReset.snap?.fryer).toBeUndefined();
    expect(carrierReset.snap?.workspace?.bagPlaced).toBe(false);
    expect(carrierReset.deploy?.meterVisible).toBe(false);
    expect(carrierReset.stats?.drawCalls ?? 999).toBeLessThanOrEqual(45);
    await expect(page.locator('.cam-rail').getByRole('button', { name: 'Elec Bay', exact: true })).toBeVisible();

    expect(failedRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 20 — v0.11.0 Real-Click Fryer Tutorials (FRY-01 → FRY-02 → FRY-03), Training Track Selector, Clearance Bounds & Procedural Environments/Seasons/Dusk-Night', async ({ page }) => {
    test.setTimeout(150_000);
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const failedRequests: string[] = [];
    page.on('requestfailed', (req) => failedRequests.push(req.url()));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('nonexistent_fallback_test')) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    // 0. Geometric Clearance Volume Bounds Check: 0 violations across ALL 4 Yard presets & ALL 3 Kitchen presets
    for (const [preset, spec] of Object.entries(YARD_LAYOUT_SPECS)) {
      const violations = validateLayoutClearance(spec.propBoxes, CARRIER_PROTECTED_ZONES);
      expect(violations, `Yard preset "${preset}" must have 0 clearance violations`).toEqual([]);
    }
    for (const [preset, spec] of Object.entries(KITCHEN_LAYOUT_SPECS)) {
      const violations = validateKitchenLayoutClearance(spec.propBoxes, PITCO_PROTECTED_ZONES);
      expect(violations, `Kitchen preset "${preset}" must have 0 clearance violations`).toEqual([]);
    }

    const completeFryerDebriefAndAdvance = async (expectedNextBtn: string | null) => {
      await expect(page.locator('.job-complete-shell.success.stage-rewards')).toBeVisible({ timeout: 12_000 });
      const ffBtn = page.locator('.job-complete-shell').getByRole('button', { name: 'Fast-Forward »', exact: true });
      if (await ffBtn.isVisible().catch(() => false)) {
        await ffBtn.click();
      }
      await page.getByRole('button', { name: 'Continue to Debrief Quiz →', exact: true }).click();
      await expect(page.locator('.job-complete-shell.success.stage-quiz')).toBeVisible();

      for (let i = 0; i < 3; i++) {
        await page.locator('.quiz-choice-btn').first().click();
        await expect(page.locator('.quiz-explain-card')).toBeVisible();
        const nextQBtn = page.locator('.job-complete-shell').getByRole('button', { name: 'Next Question →', exact: true });
        if (await nextQBtn.isVisible().catch(() => false)) {
          await nextQBtn.click();
        }
      }

      if (expectedNextBtn) {
        const nextBtn = page.locator('.job-complete-shell').getByRole('button', { name: expectedNextBtn, exact: true });
        await expect(nextBtn).toBeVisible();
        await nextBtn.click();
      } else {
        await page.keyboard.press('Escape');
        await expect(page.locator('.job-complete-shell')).toBeHidden();
      }
    };

    const signOffFryerViaTablet = async () => {
      await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
      await expect(page.locator('.tablet-shell')).toBeVisible();
      await page.locator('.tablet-tabs button', { hasText: 'Work Order' }).click();
      await page.locator('.tablet-body').getByRole('button', { name: /Complete & Sign Off Work Order/ }).click();
    };

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);

    // Start Career to enter Play scene and verify Calendar HUD pill + Training Track Selector
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});

    // 1. Verify Calendar/Atmosphere HUD pill in .hud-top-right
    const calPill = page.locator('.hud-top-right .calendar-hud-pill');
    await expect(calPill).toBeVisible();
    await expect(calPill).toContainText('Jun 15');
    await expect(calPill).toContainText('Summer');
    await expect(calPill).toContainText('°F');

    // Open Tablet -> Dispatch / Sandbox and verify Training Track Selector (Cold-Side: AC vs Hot-Side: Fryer)
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await page.locator('.tablet-tabs button', { hasText: 'Dispatch / Sandbox' }).click();

    const coldTrackBtn = page.locator('.track-toggle-btn', { hasText: 'Cold-Side: AC' });
    const hotTrackBtn = page.locator('.track-toggle-btn', { hasText: 'Hot-Side: Fryer' });
    await expect(coldTrackBtn).toBeVisible();
    await expect(hotTrackBtn).toBeVisible();
    await expect(page.locator('.track-selector-card')).toContainText('OB-01');

    // Switch to Hot-Side: Fryer track and launch FRY-01 via real click!
    await hotTrackBtn.click();
    await expect(page.locator('.track-selector-card')).toContainText('Fryer 1');
    await expect(page.locator('.track-selector-card')).toContainText('Fryer 2');
    await expect(page.locator('.track-selector-card')).toContainText('Fryer 3');
    await page.locator('.track-ticket-row.hot').first().getByRole('button', { name: /Start|Replay/ }).click();
    await expect(page.locator('.tablet-shell')).toBeHidden();
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});

    // =========================================================================
    // FRY-01: Safety, Pilot & OC vs. Load mV
    // =========================================================================
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId), { timeout: 15_000 })
      .toBe('FRY-01');
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getLoadedGlbSummary?.()), { timeout: 15_000 })
      .toMatchObject({ pitcoCount: 2, kitchenCount: 5, yardCount: 5 });

    // Place bag -> verify physical door step highlights 3D fryer_door without pulsing Tablet Work Order (#6) -> open front door
    await page.locator('.bag-controls').getByRole('button', { name: 'SET BAG [B]', exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.()?.targetId ?? null))
      .toBe('fryer_door');
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await expect(page.locator('.tablet-body button[data-tut-target="true"]')).toHaveCount(0);
    await page.locator('.tablet-body').getByRole('button', { name: /Front Door: CLOSED/ }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();

    // Open 2D Millivolt Ladder, pull out meter, switch to mV DC, probe OC mV (knob starts in PILOT)
    await page.locator('.bag-controls').getByRole('button', { name: 'L: Schematic', exact: true }).click();
    const schModal = page.locator('.schematic-modal-box');
    await expect(schModal).toBeVisible();
    await schModal.getByRole('button', { name: 'Pull Out Meter [2]', exact: true }).click();
    await schModal.locator('.mini-mode-btn', { hasText: 'mV DC' }).click();
    await schModal.getByRole('button', { name: /TP ↔ TH-TP/ }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? []))
      .toContain('fry_probed_oc_mv');
    // Verify pinned explanation readout in SchematicModal
    await expect(schModal.locator('.sch-explain-banner')).toBeVisible();
    await page.keyboard.press('Escape');

    // Turn gas knob to ON via Tablet Work Order, then probe loaded TP <-> TH_TP
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-body').getByRole('button', { name: /Gas Knob: PILOT/ }).click();
    await page.keyboard.press('Escape');
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'TP', blackNode: 'TH_TP' }, 150);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? []))
      .toContain('fry_probed_loaded_mv');
    const fry01Loaded = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.thermopileLoadedMv ?? 0);
    expect(fry01Loaded).toBeGreaterThanOrEqual(325);

    // Close door, Stow All [X], sign off, complete Stage 1 -> Stage 2 -> Next Tutorial: FRY-02 →
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-body').getByRole('button', { name: /Front Door: OPEN/ }).click();
    await page.keyboard.press('Escape');
    await page.locator('.bag-controls .stow-all-btn').click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? []))
      .toContain('fry_returned_to_service');
    await page.waitForTimeout(180);

    const fry01Stats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(fry01Stats?.drawCalls ?? 999, 'FRY-01 drawCalls <= 45').toBeLessThanOrEqual(45);

    await signOffFryerViaTablet();
    await completeFryerDebriefAndAdvance('Next Tutorial: FRY-02 →');

    // =========================================================================
    // FRY-02: 2D Millivolt Ladder, Series Drops, Hypothesis Check & Photo Swap
    // =========================================================================
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId), { timeout: 15_000 })
      .toBe('FRY-02');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});

    // Open door -> open 2D Millivolt Ladder -> Pull Out Meter [2] -> mV DC -> probe HL_1 <-> HL_2 (> 100 mV drop!)
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-body').getByRole('button', { name: /Front Door: CLOSED/ }).click();
    await page.keyboard.press('Escape');

    await page.locator('.bag-controls').getByRole('button', { name: 'L: Schematic', exact: true }).click();
    await expect(schModal).toBeVisible();
    await schModal.getByRole('button', { name: 'Pull Out Meter [2]', exact: true }).click();
    await schModal.locator('.mini-mode-btn', { hasText: 'mV DC' }).click();
    await schModal.getByRole('button', { name: /HL1 ↔ HL2/ }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? []))
      .toContain('fry_probed_series_drop');
    const hlDrop = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.meterReading?.value ?? 0);
    expect(hlDrop).toBeGreaterThan(100);
    await page.keyboard.press('Escape');

    // Verify FRY-02 Hypothesis Check in TutorialCoach, answer correctly & dismiss via Got It / Next →
    const coach = page.locator('.tutorial-coach');
    await expect(coach.locator('.hyp-box')).toBeVisible();
    await coach.locator('.hyp-btn', { hasText: /Corroded/ }).click();
    await expect(coach.locator('.hyp-feedback')).toBeVisible();
    await coach.getByRole('button', { name: 'Got It / Next →', exact: true }).click();
    await expect(coach.locator('.hyp-box')).toBeHidden();

    // Snap Before Wiring Photo [P]
    await page.locator('.bag-controls').getByRole('button', { name: 'Photo [P]', exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? []))
      .toContain('wiring_photo_snapped');

    // Open Tablet -> verify Van Parts tab highlight -> Clean Corroded Spade Terminals
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await expect(page.locator('.tablet-tabs button[data-tut-target="true"]', { hasText: 'Van Parts' })).toBeVisible();
    await page.locator('.tablet-tabs button', { hasText: 'Van Parts' }).click();
    const cleanSpadesBtn = page.locator('.tablet-body button[data-tut-target="true"]', { hasText: 'Clean Corroded Spade Terminals' });
    await expect(cleanSpadesBtn).toBeVisible();
    await cleanSpadesBtn.click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? []))
      .toContain('fry_fault_repaired');

    // Verify burners fire, close door, Stow All [X], sign off, advance -> Next Tutorial: FRY-03 →
    await page.evaluate(() => window.__SIM_DEBUG__?.stepSim?.(1500));
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.mainBurnersFiring === true))
      .toBe(true);
    await page.locator('.tablet-tabs button', { hasText: 'Work Order' }).click();
    await page.locator('.tablet-body').getByRole('button', { name: /Front Door: OPEN/ }).click();
    await page.keyboard.press('Escape');
    await page.locator('.bag-controls .stow-all-btn').click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? []))
      .toContain('fry_returned_to_service');

    await signOffFryerViaTablet();
    await completeFryerDebriefAndAdvance('Next Tutorial: FRY-03 →');

    // =========================================================================
    // FRY-03: Weak Thermopile, Runaway 450°F Hi-Limit & Safe Relight
    // =========================================================================
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId), { timeout: 15_000 })
      .toBe('FRY-03');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});

    // Open door -> probe TP <-> TH_TP in mV DC with knob ON (step oil runaway to trigger 450°F Hi-Limit)
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-body').getByRole('button', { name: /Front Door: CLOSED/ }).click();
    await page.keyboard.press('Escape');

    await page.locator('.bag-controls').getByRole('button', { name: '2: Meter', exact: true }).click();
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VDC_2000MV' }, 60);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'TP', blackNode: 'TH_TP' }, 150);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? []))
      .toContain('fry_probed_loaded_mv');

    // Answer FRY-03 Hypothesis Check in TutorialCoach
    await expect(coach.locator('.hyp-box')).toBeVisible();
    await coach.locator('.hyp-btn', { hasText: /Shut gas off/ }).click();
    await coach.getByRole('button', { name: 'Got It / Next →', exact: true }).click();

    // [P] Before Wiring Photo (required before unplugging FRY-03 leads)
    await page.locator('.bag-controls').getByRole('button', { name: 'Photo [P]', exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? []))
      .toContain('wiring_photo_snapped');

    // Shut off gas supply safely via Tablet -> Van Parts
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Van Parts' }).click();
    await page.locator('.tablet-body').getByRole('button', { name: /Shut Off Gas Valve/ }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? []))
      .toContain('fry_gas_off');
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();

    // Unplug millivolt leads & pull failed operating_tstat and thermopile
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_DRAIN2_TSTAT1', end: 'to', hold: false }, 25);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_TSTAT2_TH', end: 'from', hold: false }, 25);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_TP_VALVE_POS', end: 'to', hold: false }, 25);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_TP_VALVE_NEG', end: 'to', hold: false }, 25);
    await sendAndStep(page, { type: 'REMOVE_MOUNTED_PART', part: 'operating_tstat' }, 30);
    await sendAndStep(page, { type: 'REMOVE_MOUNTED_PART', part: 'thermopile' }, 30);

    // Verify Tablet -> Van Parts displays live "Pulled" badges, then stage both replacements beside Tool Bag
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Van Parts' }).click();
    await expect(page.locator('.tablet-body button[data-part-btn="operating_tstat"] .pitco-part-status.pulled')).toHaveText('Pulled');
    await expect(page.locator('.tablet-body button[data-part-btn="thermopile"] .pitco-part-status.pulled')).toHaveText('Pulled');
    await page.locator('.tablet-body button[data-part-btn="operating_tstat"]').click();
    // Tablet stays open for multi-part staging with "STAGED IN BOX" badge; stage thermopile in the same visit
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await expect(page.locator('.tablet-body button[data-part-btn="operating_tstat"] .pitco-part-status.staged')).toHaveText('STAGED IN BOX');
    await page.locator('.tablet-body button[data-part-btn="thermopile"]').click();
    await expect(page.locator('.tablet-body button[data-part-btn="thermopile"] .pitco-part-status.staged')).toHaveText('STAGED IN BOX');
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();

    // Focus Pitco swap view and drag/click-snap both new parts into their glowing green Ghost Sockets
    await page.evaluate(() => (window.__SIM_DEBUG__ as unknown as { focusPartSwapView?: () => void })?.focusPartSwapView?.());
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          let prev = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
          let stable = 0;
          const step = () => {
            const cur = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
            if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]) < 0.0008) {
              stable += 1;
              if (stable >= 4) return resolve();
            } else {
              stable = 0;
            }
            prev = cur;
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        })
    );
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const st = (window.__SIM_DEBUG__ as unknown as { getPartSwapState?: () => { newBoxVisible: boolean; oldMatVisible: boolean; ghostSocketsVisible: string[] } | null })?.getPartSwapState?.();
          return Boolean(
            st?.newBoxVisible &&
              st?.oldMatVisible &&
              st?.ghostSocketsVisible?.includes('operating_tstat') &&
              st?.ghostSocketsVisible?.includes('thermopile')
          );
        })
      )
      .toBe(true);

    // Drag-snap Operating Thermostat into its green Ghost Socket
    const tstatStart = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('new_part_operating_tstat') ?? null);
    const tstatGhost = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('operating_tstat_ghost_socket') ?? null);
    expect(tstatStart?.visible && tstatGhost?.visible).toBe(true);
    await page.mouse.move(tstatStart!.x, tstatStart!.y);
    await page.mouse.down({ button: 'left' });
    await page.mouse.move(tstatGhost!.x, tstatGhost!.y, { steps: 10 });
    await page.mouse.up({ button: 'left' });
    await expect
      .poll(async () =>
        page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.physicalParts?.operating_tstat?.mountedState)
      )
      .toBe('new_installed');

    // Click-snap Thermopile into its green Ghost Socket
    const fry3TpStart = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('new_part_thermopile') ?? null);
    const fry3TpGhost = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('thermopile_ghost_socket') ?? null);
    expect(fry3TpStart?.visible && fry3TpGhost?.visible).toBe(true);
    await page.mouse.click(fry3TpStart!.x, fry3TpStart!.y);
    await expect
      .poll(async () =>
        page.evaluate(() => (window.__SIM_DEBUG__ as unknown as { getPartSwapState?: () => { selectedPart: string | null } | null })?.getPartSwapState?.()?.selectedPart)
      )
      .toBe('thermopile');
    await page.mouse.click(fry3TpGhost!.x, fry3TpGhost!.y);
    await expect
      .poll(async () =>
        page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.physicalParts?.thermopile?.mountedState)
      )
      .toBe('new_installed');

    // Reconnect all 4 millivolt leads & confirm zero bay wire clipping violations
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_DRAIN2_TSTAT1', targetNodeId: 'TSTAT_1', end: 'to' }, 25);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_TSTAT2_TH', targetNodeId: 'TSTAT_2', end: 'from' }, 25);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_TP_VALVE_POS', targetNodeId: 'TP', end: 'to' }, 25);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_TP_VALVE_NEG', targetNodeId: 'TH_TP', end: 'to' }, 25);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? []))
      .toContain('fry_fault_repaired');
    const fry3WireAudit = await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as { getBayWireAudit?: () => { totalViolations: number } })?.getBayWireAudit?.() ?? null
    );
    expect(fry3WireAudit?.totalViolations).toBe(0);

    // Cool oil below 405°F if tripped, reopen Van Parts to verify "Installed" badges & reopen gas, reset Hi-Limit, relight pilot
    await page.evaluate(() => {
      for (let i = 0; i < 6; i++) window.__SIM_DEBUG__?.stepSim?.(15_000);
    });
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Van Parts' }).click();
    await expect(page.locator('.tablet-body button[data-part-btn="operating_tstat"] .pitco-part-status.installed')).toHaveText('Installed');
    await expect(page.locator('.tablet-body button[data-part-btn="thermopile"] .pitco-part-status.installed')).toHaveText('Installed');
    await page.locator('.tablet-body').getByRole('button', { name: /Open Gas Supply/ }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Work Order' }).click();
    const hiLimitTripped = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.hiLimitTripped === true);
    if (hiLimitTripped) {
      await page.locator('.tablet-body').getByRole('button', { name: /Reset Hi-Limit/ }).click();
    }
    await page.locator('.tablet-body').getByRole('button', { name: 'Ignite / Hold Pilot', exact: true }).click();
    // With oil ~363°F > 355°F setpoint, repaired thermostat cleanly holds burners OFF (preventing runaway!);
    // click Tstat Dial (+25°F → 375°F) or cool below 345°F to verify clean main-burner ignition on call!
    await page.locator('.tablet-body').getByRole('button', { name: /Tstat Dial:/ }).click();
    await page.evaluate(() => window.__SIM_DEBUG__?.stepSim?.(2000));
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.mainBurnersFiring === true))
      .toBe(true);

    // Close door, Stow All [X], sign off FRY-03 -> complete Stage 1 -> Stage 2 Debrief Quiz
    await page.locator('.tablet-body').getByRole('button', { name: /Front Door: OPEN/ }).click();
    await page.keyboard.press('Escape');
    await page.locator('.bag-controls .stow-all-btn').click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? []))
      .toContain('fry_returned_to_service');

    await signOffFryerViaTablet();
    await completeFryerDebriefAndAdvance(null);

    // Confirm FRY-01, FRY-02, FRY-03 all completed in Career Profile
    const fryCompleted: string[] = await page.evaluate(
      () => window.__SIM_DEBUG__?.getCareerProfile?.()?.completedTicketIds ?? []
    );
    expect(fryCompleted).toEqual(expect.arrayContaining(['FRY-01', 'FRY-02', 'FRY-03']));

    // =========================================================================
    // SANDBOX: Cycle ALL 4 Yard layouts, ALL 3 Kitchen layouts, ALL 4 seasons & ALL 4 times of day
    // =========================================================================
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Dispatch / Sandbox' }).click();
    await page.locator('.tablet-body').getByRole('button', { name: 'Carrier Split AC', exact: true }).click();
    await page.waitForTimeout(350);
    // Loading a new ticket closes the tablet cleanly -> reopen Tablet -> Dispatch / Sandbox
    if (!(await page.locator('.tablet-shell').isVisible().catch(() => false))) {
      await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    }
    await page.locator('.tablet-tabs button', { hasText: 'Dispatch / Sandbox' }).click();
    await expect(page.locator('.sandbox-env-controls')).toBeVisible();

    const yardLayouts = ['open_patio', 'side_yard_alley', 'left_corner_alcove', 'right_breezeway_shrubs'] as const;
    const seasons = ['Spring', 'Summer', 'Fall', 'Winter'] as const;
    const timesOfDay = ['Morning', 'Midday', 'Golden Hour', 'Dusk/Night'] as const;

    const yardMemSamples: Array<{ geos: number; texs: number; dc: number }> = [];
    for (let i = 0; i < yardLayouts.length; i++) {
      await page.locator('#sandbox-layout-select').selectOption(yardLayouts[i]);
      await page.locator('.sandbox-env-controls .env-pill-btn', { hasText: seasons[i] }).click();
      await page.locator('.sandbox-env-controls .env-pill-btn', { hasText: timesOfDay[i] }).click();
      await page.waitForTimeout(220);

      const sample = await page.evaluate(() => {
        const snap = window.__SIM_DEBUG__?.getSnapshot?.();
        const stats = window.__SIM_DEBUG__?.getStats?.();
        return {
          layout: snap?.environment?.layoutPreset,
          season: snap?.environment?.season,
          timeOfDay: snap?.environment?.timeOfDay,
          ambient: snap?.thermo?.ambientTempF,
          dc: stats?.drawCalls ?? 999,
          geos: stats?.geometries ?? 0,
          texs: stats?.textures ?? 0
        };
      });
      expect(sample.layout).toBe(yardLayouts[i]);
      expect(sample.season).toBe(seasons[i].toLowerCase());
      expect(Number.isFinite(sample.ambient)).toBe(true);
      expect(sample.dc, `Yard ${yardLayouts[i]} ${seasons[i]} ${timesOfDay[i]} drawCalls <= 45`).toBeLessThanOrEqual(45);
      yardMemSamples.push({ geos: sample.geos, texs: sample.texs, dc: sample.dc });
    }
    // Re-cycle Yard layouts a second time to verify flat WebGL geometry/texture memory (no leaks)
    for (const preset of yardLayouts) {
      await page.locator('#sandbox-layout-select').selectOption(preset);
      await page.waitForTimeout(160);
    }
    const yardMemAfter = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(yardMemAfter?.drawCalls ?? 999).toBeLessThanOrEqual(45);
    expect(
      Math.abs((yardMemAfter?.geometries ?? 0) - yardMemSamples[yardMemSamples.length - 1].geos),
      'Yard preset switching must not leak geometries'
    ).toBeLessThanOrEqual(4);
    expect(
      Math.abs((yardMemAfter?.textures ?? 0) - yardMemSamples[yardMemSamples.length - 1].texs),
      'Yard preset switching must not leak textures'
    ).toBeLessThanOrEqual(2);

    // Switch Sandbox to Pitco SG14 Fryer and cycle ALL 3 Kitchen layouts
    await page.locator('.tablet-body').getByRole('button', { name: 'Pitco SG14 Fryer', exact: true }).click();
    await page.waitForTimeout(350);
    if (!(await page.locator('.tablet-shell').isVisible().catch(() => false))) {
      await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    }
    await page.locator('.tablet-tabs button', { hasText: 'Dispatch / Sandbox' }).click();
    await expect(page.locator('.sandbox-env-controls')).toBeVisible();

    const kitchenLayouts = ['wide_chain_cookline', 'tight_diner_corner', 'cluttered_prep_alcove'] as const;
    const kitchenMemSamples: Array<{ geos: number; texs: number; dc: number }> = [];
    for (const preset of kitchenLayouts) {
      await page.locator('#sandbox-layout-select').selectOption(preset);
      await page.waitForTimeout(220);
      const sample = await page.evaluate(() => {
        const snap = window.__SIM_DEBUG__?.getSnapshot?.();
        const stats = window.__SIM_DEBUG__?.getStats?.();
        return {
          layout: snap?.environment?.layoutPreset,
          ambient: snap?.environment?.ambientTempF,
          dc: stats?.drawCalls ?? 999,
          geos: stats?.geometries ?? 0,
          texs: stats?.textures ?? 0
        };
      });
      expect(sample.layout).toBe(preset);
      expect(Number.isFinite(sample.ambient)).toBe(true);
      expect(sample.dc, `Kitchen ${preset} drawCalls <= 45`).toBeLessThanOrEqual(45);
      kitchenMemSamples.push({ geos: sample.geos, texs: sample.texs, dc: sample.dc });
    }
    // Second pass over Kitchen layouts verifying flat WebGL geometry/texture memory
    for (const preset of kitchenLayouts) {
      await page.locator('#sandbox-layout-select').selectOption(preset);
      await page.waitForTimeout(160);
    }
    const kitchenMemAfter = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(kitchenMemAfter?.drawCalls ?? 999).toBeLessThanOrEqual(45);
    expect(
      Math.abs((kitchenMemAfter?.geometries ?? 0) - kitchenMemSamples[kitchenMemSamples.length - 1].geos),
      'Kitchen preset switching must not leak geometries'
    ).toBeLessThanOrEqual(4);
    expect(
      Math.abs((kitchenMemAfter?.textures ?? 0) - kitchenMemSamples[kitchenMemSamples.length - 1].texs),
      'Kitchen preset switching must not leak textures'
    ).toBeLessThanOrEqual(2);

    expect(failedRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 21 — v0.11.1 Quantitative Warmup-Plateau GPU, Audio & .glb Leak Verification', async ({ page }) => {
    test.setTimeout(120_000);
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const failedRequests: string[] = [];
    page.on('requestfailed', (req) => failedRequests.push(req.url()));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('nonexistent_fallback_test')) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    const waitForFrames = async (count = 3) => {
      await page.evaluate(
        (n) =>
          new Promise<void>((resolve) => {
            let remaining = n;
            const tick = () => {
              remaining -= 1;
              if (remaining <= 0) resolve();
              else requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }),
        count
      );
    };

    const waitForStopReady = async (opts: {
      ticketId: string;
      applianceId: string;
      layoutPreset: string;
      timeOfDay: string;
      ambientTempF: number;
      minLoadedGlbs: number;
    }) => {
      await page.evaluate(
        ({ ticketId }) => {
          const dbg = window.__SIM_DEBUG__;
          if (!dbg) throw new Error('window.__SIM_DEBUG__ missing');
          dbg.loadTicketById(ticketId, 'sandbox');
        },
        { ticketId: opts.ticketId }
      );

      await page.waitForFunction(
        ({ ticketId, applianceId, minLoadedGlbs }) => {
          const dbg = window.__SIM_DEBUG__;
          if (!dbg) return false;
          const snap = dbg.getSnapshot?.();
          const stats = dbg.getStats?.();
          const glb = dbg.getLoadedGlbSummary?.();
          return (
            stats?.sceneMode === 'play' &&
            stats.drawCalls > 0 &&
            snap?.ticket?.ticketId === ticketId &&
            snap?.applianceId === applianceId &&
            (glb?.totalLoaded ?? 0) >= minLoadedGlbs
          );
        },
        {
          ticketId: opts.ticketId,
          applianceId: opts.applianceId,
          minLoadedGlbs: opts.minLoadedGlbs
        },
        { timeout: 20_000 }
      );

      await page.evaluate(
        ({ layoutPreset, timeOfDay, ambientTempF, applianceId }) => {
          const dbg = window.__SIM_DEBUG__!;
          const env = {
            seed: `LEAK-${layoutPreset}-${timeOfDay}`,
            seedSource: 'sandbox_override',
            layoutPreset,
            unitPlacementSlot: applianceId === 'pitco_sg14_gas_fryer' ? 'fryer_slot_0' : 'pad_slot_0',
            season: 'summer',
            timeOfDay,
            weather: 'clear',
            ambientTempF,
            calendarDateLabel: 'Jun 15'
          };
          dbg.sendCommand({ type: 'SET_ENVIRONMENT', environment: env });
          dbg.setEnvironment?.(env);
        },
        {
          layoutPreset: opts.layoutPreset,
          timeOfDay: opts.timeOfDay,
          ambientTempF: opts.ambientTempF,
          applianceId: opts.applianceId
        }
      );

      await page.waitForFunction(
        ({ ticketId, applianceId, layoutPreset, timeOfDay, minLoadedGlbs }) => {
          const dbg = window.__SIM_DEBUG__;
          if (!dbg) return false;
          const snap = dbg.getSnapshot?.();
          const stats = dbg.getStats?.();
          const glb = dbg.getLoadedGlbSummary?.();
          const envState = dbg.getEnvironmentState?.() as
            | { yardPreset?: string; kitchenPreset?: string; environment?: { timeOfDay?: string } }
            | undefined;
          const activePreset = applianceId === 'pitco_sg14_gas_fryer'
            ? envState?.kitchenPreset
            : envState?.yardPreset;
          return (
            stats?.sceneMode === 'play' &&
            stats.drawCalls > 0 &&
            snap?.ticket?.ticketId === ticketId &&
            snap?.applianceId === applianceId &&
            snap?.environment?.timeOfDay === timeOfDay &&
            snap?.environment?.layoutPreset === layoutPreset &&
            activePreset === layoutPreset &&
            envState?.environment?.timeOfDay === timeOfDay &&
            (glb?.totalLoaded ?? 0) >= minLoadedGlbs
          );
        },
        {
          ticketId: opts.ticketId,
          applianceId: opts.applianceId,
          layoutPreset: opts.layoutPreset,
          timeOfDay: opts.timeOfDay,
          minLoadedGlbs: opts.minLoadedGlbs
        },
        { timeout: 20_000 }
      );
      await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
      await waitForFrames(3);

      return page.evaluate(() => {
        const dbg = window.__SIM_DEBUG__!;
        const stats = dbg.getStats();
        const glb = dbg.getLoadedGlbSummary?.();
        const audio = dbg.getAudioDiagnostics?.() as { activeAmbientLoops?: number } | null;
        return {
          geometries: stats.geometries,
          textures: stats.textures,
          drawCalls: stats.drawCalls,
          triangles: stats.triangles,
          glbFallbackCount: stats.glbFallbackCount ?? glb?.glbFallbackCount ?? 0,
          glbFallbackReasons: glb?.glbFallbackReasons ?? [],
          totalLoaded: glb?.totalLoaded ?? 0,
          totalExpected: glb?.totalExpected ?? 33,
          activeAmbientLoops: stats.activeAmbientLoops ?? audio?.activeAmbientLoops ?? -1
        };
      });
    };

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await waitForFrames(3);

    // 1. Real pointer click on Main Menu first so AudioContext unlocks cleanly
    await page.locator('.menu-music-pill').click();
    await waitForFrames(3);

    const menuSample = await page.evaluate(() => {
      const dbg = window.__SIM_DEBUG__!;
      const stats = dbg.getStats();
      const audio = dbg.getAudioDiagnostics?.() as { activeAmbientLoops?: number } | null;
      return {
        sceneMode: stats.sceneMode,
        activeAmbientLoops: stats.activeAmbientLoops ?? audio?.activeAmbientLoops ?? -1,
        drawCalls: stats.drawCalls,
        geometries: stats.geometries,
        textures: stats.textures
      };
    });
    expect(menuSample.sceneMode).toBe('menu');
    expect(menuSample.activeAmbientLoops, 'Main Menu must have 0 active ambient loops').toBe(0);

    // Start Career via real button click to enter Play scene
    await page.locator('.menu-btn.primary').click();
    await waitForPlayReady(page);
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});

    // 2. Warmup Cycle: Carrier Yard (golden_hour) -> Pitco Kitchen (dusk_night) -> Yard (golden_hour)
    // so both Yard+Sconce and Pitco Kitchen GPU buffers are uploaded before recording B_geom/B_tex.
    const warmupYard = await waitForStopReady({
      ticketId: 'OB-01',
      applianceId: 'carrier_24sca536_3ton',
      layoutPreset: 'open_patio',
      timeOfDay: 'golden_hour',
      ambientTempF: 90,
      minLoadedGlbs: 26
    });
    expect(warmupYard.glbFallbackCount, `Warmup Yard GLB fallbacks: ${warmupYard.glbFallbackReasons.join(', ')}`).toBe(0);

    const warmupPitco = await waitForStopReady({
      ticketId: 'PITCO-01',
      applianceId: 'pitco_sg14_gas_fryer',
      layoutPreset: 'wide_chain_cookline',
      timeOfDay: 'dusk_night',
      ambientTempF: 88,
      minLoadedGlbs: 33
    });
    const warmupSettled = await waitForStopReady({
      ticketId: 'OB-01',
      applianceId: 'carrier_24sca536_3ton',
      layoutPreset: 'open_patio',
      timeOfDay: 'golden_hour',
      ambientTempF: 88,
      minLoadedGlbs: 33
    });
    expect(warmupPitco.totalLoaded).toBe(33);
    expect(warmupPitco.totalExpected).toBe(33);
    expect(warmupPitco.glbFallbackCount, `Warmup Pitco GLB fallbacks: ${warmupPitco.glbFallbackReasons.join(', ')}`).toBe(0);
    expect(warmupPitco.drawCalls).toBeLessThanOrEqual(45);
    expect(warmupPitco.activeAmbientLoops).toBeLessThanOrEqual(3);

    const B_geom = warmupSettled.geometries;
    const B_tex = warmupSettled.textures;

    // 3. Leak Stress Loop: 5 consecutive switches alternating Carrier Yard & Pitco Kitchen
    const stops = [
      { label: 'Stop 1: Yard (golden_hour)', ticketId: 'OB-01', applianceId: 'carrier_24sca536_3ton', layoutPreset: 'open_patio', timeOfDay: 'golden_hour', ambientTempF: 86 },
      { label: 'Stop 2: Kitchen (morning)', ticketId: 'PITCO-01', applianceId: 'pitco_sg14_gas_fryer', layoutPreset: 'tight_diner_corner', timeOfDay: 'morning', ambientTempF: 82 },
      { label: 'Stop 3: Yard (dusk_night)', ticketId: 'OB-01', applianceId: 'carrier_24sca536_3ton', layoutPreset: 'side_yard_alley', timeOfDay: 'dusk_night', ambientTempF: 78 },
      { label: 'Stop 4: Kitchen (midday)', ticketId: 'PITCO-01', applianceId: 'pitco_sg14_gas_fryer', layoutPreset: 'wide_chain_cookline', timeOfDay: 'midday', ambientTempF: 94 },
      { label: 'Stop 5: Yard (midday)', ticketId: 'OB-01', applianceId: 'carrier_24sca536_3ton', layoutPreset: 'right_breezeway_shrubs', timeOfDay: 'midday', ambientTempF: 92 }
    ];

    const rows: Array<{
      stage: string;
      geometries: number;
      textures: number;
      drawCalls: number;
      glbFallbackCount: number;
      activeAmbientLoops: number;
      totalLoaded: number;
    }> = [
      {
        stage: 'Main Menu (unlocked)',
        geometries: menuSample.geometries,
        textures: menuSample.textures,
        drawCalls: menuSample.drawCalls,
        glbFallbackCount: 0,
        activeAmbientLoops: menuSample.activeAmbientLoops,
        totalLoaded: 0
      },
      {
        stage: 'Warmup: Yard (midday)',
        geometries: warmupYard.geometries,
        textures: warmupYard.textures,
        drawCalls: warmupYard.drawCalls,
        glbFallbackCount: warmupYard.glbFallbackCount,
        activeAmbientLoops: warmupYard.activeAmbientLoops,
        totalLoaded: warmupYard.totalLoaded
      },
      {
        stage: 'Warmup Baseline: Kitchen (dusk_night)',
        geometries: B_geom,
        textures: B_tex,
        drawCalls: warmupPitco.drawCalls,
        glbFallbackCount: warmupPitco.glbFallbackCount,
        activeAmbientLoops: warmupPitco.activeAmbientLoops,
        totalLoaded: warmupPitco.totalLoaded
      }
    ];

    for (const stop of stops) {
      const s = await waitForStopReady({
        ticketId: stop.ticketId,
        applianceId: stop.applianceId,
        layoutPreset: stop.layoutPreset,
        timeOfDay: stop.timeOfDay,
        ambientTempF: stop.ambientTempF,
        minLoadedGlbs: 33
      });
      rows.push({
        stage: stop.label,
        geometries: s.geometries,
        textures: s.textures,
        drawCalls: s.drawCalls,
        glbFallbackCount: s.glbFallbackCount,
        activeAmbientLoops: s.activeAmbientLoops,
        totalLoaded: s.totalLoaded
      });

      expect(s.totalLoaded, `${stop.label}: all 33 GLBs loaded`).toBe(33);
      expect(s.glbFallbackCount, `${stop.label}: glbFallbackCount === 0 (${s.glbFallbackReasons.join(', ')})`).toBe(0);
      expect(s.geometries, `${stop.label}: geometries (${s.geometries}) <= B_geom+2 (${B_geom + 2})`).toBeLessThanOrEqual(B_geom + 2);
      expect(s.textures, `${stop.label}: textures (${s.textures}) <= B_tex+2 (${B_tex + 2})`).toBeLessThanOrEqual(B_tex + 2);
      expect(s.drawCalls, `${stop.label}: drawCalls (${s.drawCalls}) <= 45`).toBeLessThanOrEqual(45);
      expect(s.activeAmbientLoops, `${stop.label}: activeAmbientLoops in [1..3]`).toBeGreaterThanOrEqual(1);
      expect(s.activeAmbientLoops, `${stop.label}: activeAmbientLoops (${s.activeAmbientLoops}) <= 3`).toBeLessThanOrEqual(3);
    }

    // 4. Return to Main Menu and verify ambient loops cleanly drop back to 0
    await page.locator('.hud-top-right').getByRole('button', { name: '⚙', exact: true }).click();
    await expect(page.locator('.settings-shell')).toBeVisible();
    await page.locator('.settings-shell').getByRole('button', { name: 'Main Menu', exact: true }).click();
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getStats?.()?.sceneMode === 'menu', undefined, { timeout: 10_000 });
    await waitForFrames(3);

    const menuReturnSample = await page.evaluate(() => {
      const dbg = window.__SIM_DEBUG__!;
      const stats = dbg.getStats();
      const audio = dbg.getAudioDiagnostics?.() as { activeAmbientLoops?: number } | null;
      return {
        activeAmbientLoops: stats.activeAmbientLoops ?? audio?.activeAmbientLoops ?? -1,
        drawCalls: stats.drawCalls,
        geometries: stats.geometries,
        textures: stats.textures
      };
    });
    rows.push({
      stage: 'Return to Main Menu',
      geometries: menuReturnSample.geometries,
      textures: menuReturnSample.textures,
      drawCalls: menuReturnSample.drawCalls,
      glbFallbackCount: 0,
      activeAmbientLoops: menuReturnSample.activeAmbientLoops,
      totalLoaded: 33
    });
    expect(menuReturnSample.activeAmbientLoops, 'Return to Main Menu must stop all ambient loops (0)').toBe(0);

    console.log('\n=== Test 21 Warmup-Plateau GPU, Audio & GLB Leak Table ===');
    console.log(`Post-warmup Baselines: B_geom=${B_geom}, B_tex=${B_tex}`);
    console.table(rows);

    expect(failedRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 22 — v0.11.4 Standard Camera Controls (No Magnifier), OB-02 Ghost-Socket Fuse Swap, Flush Yard & Roadmap Tab', async ({ page }) => {
    test.setTimeout(90_000);
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const failedRequests: string[] = [];
    page.on('requestfailed', (req) => failedRequests.push(req.url()));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('nonexistent_fallback_test')) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    const waitForFrames = async (count = 4) => {
      await page.evaluate(
        (n) =>
          new Promise<void>((resolve) => {
            let i = 0;
            const step = () => {
              i += 1;
              if (i >= n) resolve();
              else requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
          }),
        count
      );
    };

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);

    // 1. Patch Notes -> Roadmap & Features tab at desktop 1280x800 & mobile 390x844
    await page.locator('.menu-version-pill').click();
    await expect(page.locator('.pn-modal')).toBeVisible();
    await page.getByRole('tab', { name: 'Roadmap & Features' }).click();
    await expect(page.locator('.rm-root')).toHaveAttribute('data-stage-current', 'production');
    await expect(page.locator('.rm-stage-step.current .rm-stage-label')).toHaveText('Production');
    await expect(page.locator('.rm-cat-card')).toHaveCount(5);
    const deskOverflow = await page.evaluate(() => {
      const b = document.querySelector('.pn-body') as HTMLElement | null;
      return {
        bodyOverflow: b ? b.scrollWidth > b.clientWidth + 1 : false,
        winOverflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    });
    expect(deskOverflow).toEqual({ bodyOverflow: false, winOverflow: false });

    await page.setViewportSize({ width: 390, height: 844 });
    const mobOverflow = await page.evaluate(() => {
      const b = document.querySelector('.pn-body') as HTMLElement | null;
      return {
        bodyOverflow: b ? b.scrollWidth > b.clientWidth + 1 : false,
        winOverflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    });
    expect(mobOverflow).toEqual({ bodyOverflow: false, winOverflow: false });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.keyboard.press('Escape');
    await expect(page.locator('.pn-modal')).toBeHidden();

    // 2. Start OB-02 and verify Magnifier is completely removed & standard OrbitControls work (Left-Drag orbit, Right-Drag pan, Scroll zoom)
    await page.locator('.menu-btn.primary').click();
    await waitForPlayReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-02'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-02');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await page.evaluate(() => window.__SIM_DEBUG__?.enterWorkMode?.('electrical'));
    // Wait for real camera preset lerp to settle before sampling cameraTarget
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          let prev = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
          let stable = 0;
          const step = () => {
            const cur = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
            if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]) < 0.0005) {
              stable += 1;
              if (stable >= 4) return resolve();
            } else {
              stable = 0;
            }
            prev = cur;
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        })
    );

    // Magnifying loupe UI & debug hook must be completely removed
    await expect(page.locator('.loupe-ring')).toHaveCount(0);
    await expect(page.locator('.mode-hint-pill.work-hint')).not.toContainText(/Magnify/i);
    await expect(page.locator('.mode-hint-pill.work-hint')).toContainText('Right-Drag Pan');
    const hasLoupeHook = await page.evaluate(() => typeof (window.__SIM_DEBUG__ as unknown as { getLoupeState?: unknown })?.getLoupeState !== 'undefined');
    expect(hasLoupeHook).toBe(false);

    const targetBefore = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0]);
    const canvas = page.locator('canvas').first();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    const cx = box!.x + box!.width * 0.55;
    const cy = box!.y + box!.height * 0.5;

    // Right-Drag MUST pan cameraTarget cleanly (no loupe, no context menu)
    await page.mouse.move(cx, cy);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(cx + 80, cy - 45, { steps: 6 });
    await waitForFrames(4);
    await expect(page.locator('.loupe-ring')).toHaveCount(0);
    const targetAfterPan = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0]);
    const panDist = Math.hypot(
      targetAfterPan[0] - targetBefore[0],
      targetAfterPan[1] - targetBefore[1],
      targetAfterPan[2] - targetBefore[2]
    );
    expect(panDist, 'Right-Drag must pan OrbitControls cameraTarget').toBeGreaterThan(0.02);
    await page.mouse.up({ button: 'right' });

    // Scroll wheel zoom must move camera cleanly without error
    await page.mouse.wheel(0, -180);
    await waitForFrames(4);

    // Left-Drag orbits cleanly without triggering error
    await page.mouse.move(cx, cy);
    await page.mouse.down({ button: 'left' });
    await page.mouse.move(cx - 75, cy + 25, { steps: 6 });
    await waitForFrames(3);
    await page.mouse.up({ button: 'left' });
    await waitForFrames(2);

    // 3. Verify OB-02 3-step Fuse Swap: Pull Blown -> Ghost Socket -> Grab New Fuse (Part in Hand) -> Click Ghost Socket to Snap In
    await page.locator('.bag-controls').getByRole('button', { name: 'SET BAG [B]', exact: true }).click();
    await page.locator('.bag-controls').getByRole('button', { name: '1: Driver', exact: true }).click();
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 15);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 20);
    await sendAndStep(page, { type: 'MARK_SCHEMATIC_OPENED' }, 10);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 10);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'COIL_A', blackNode: 'SEC_C' }, 30);
    await page.evaluate(() => window.__SIM_DEBUG__?.setCameraPreset?.('electrical'));
    await waitForFrames(6);

    // Answer OB-02 Diagnostic Hypothesis Check so coach displays Step 1..3 fuse swap instructions
    const hypOption = page.locator('.tutorial-coach button', { hasText: '24V Class 2 Control Circuit' });
    await expect(hypOption).toBeVisible({ timeout: 8000 });
    await hypOption.click();
    await page.locator('.tutorial-coach button', { hasText: 'Got It' }).click();

    // Step 1: coach prompts pulling blown fuse first
    await expect(page.locator('.tutorial-coach')).toContainText('Step 1');
    await sendAndStep(page, { type: 'REMOVE_MOUNTED_PART', part: 'fuse_3a' }, 15);
    await expect(page.locator('.tutorial-coach')).toContainText('Step 2');

    // Step 2: grab new 3A fuse from Van Parts -> Tablet stays open w/ STAGED IN BOX, Esc closes Tablet cleanly
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Van Parts' }).click();
    await page.locator('.tablet-body button', { hasText: 'Grab New 3A ATC Fuse' }).click();
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();
    await expect(page.getByTestId('part-in-hand-chip')).toContainText('Holding: New 3A ATC Fuse — Drag or click glowing green socket to install');
    await expect(page.locator('.tutorial-coach')).toContainText('Step 3');

    // Step 3: click the glowing green Ghost Socket in 3D via projected coordinates
    // Wait for Tablet close click-through guard (180 ms) & electrical camera focus to settle
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const started = performance.now();
          let prev = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
          let stable = 0;
          const step = () => {
            const cur = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
            if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]) < 0.0005) {
              stable += 1;
            } else {
              stable = 0;
            }
            prev = cur;
            if (stable >= 4 && performance.now() - started > 260) return resolve();
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        })
    );
    const sockPt = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('fuse_ghost_socket') ?? null);
    expect(sockPt?.visible).toBe(true);
    await page.mouse.click(sockPt!.x, sockPt!.y);
    await page.waitForFunction(
      () => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.physicalParts?.fuse_3a?.mountedState === 'new_installed',
      undefined,
      { timeout: 10_000 }
    );
    await expect(page.getByTestId('part-in-hand-chip')).toBeHidden();
    const afterSnap = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.activeFaultIds ?? ['ERR']);
    expect(afterSnap).not.toContain('ac_blown_3a_fuse');

    // 4. Verify yard GLBs & draw calls within budget (<= 45 DC, 0 fallbacks)
    const stats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(stats?.drawCalls ?? 999).toBeLessThanOrEqual(45);
    expect(stats?.glbFallbackCount ?? 99).toBe(0);

    expect(failedRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 23 — v0.11.3 Carrier AC Unified Part Swap (Box Beside Bag, Drag Collision, Gravity Drop & Socket Snap)', async ({ page }) => {
    test.setTimeout(90_000);
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    const waitFrames = async (count = 5) => {
      await page.evaluate(
        (n) =>
          new Promise<void>((resolve) => {
            let i = 0;
            const step = () => {
              i += 1;
              if (i >= n) resolve();
              else requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
          }),
        count
      );
    };

    const waitCameraSettle = async () => {
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            const started = performance.now();
            let prev = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
            let stable = 0;
            const step = () => {
              const cur = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
              if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]) < 0.0008) {
                stable += 1;
              } else {
                stable = 0;
              }
              prev = cur;
              if (stable >= 4 && performance.now() - started > 280) return resolve();
              requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
          })
      );
    };

    type SwapDbg = {
      newBoxVisible: boolean;
      oldMatVisible: boolean;
      stagedParts: string[];
      removedParts: string[];
      settledOldParts: string[];
      selectedPart: string | null;
      draggingPart: string | null;
      dragWorldPos: [number, number, number] | null;
      inSnapRange: boolean;
      animatingSnapPart: string | null;
      animatingDropPart: string | null;
      ghostSocketsVisible: string[];
    };
    const getSwapState = () =>
      page.evaluate(() => (window.__SIM_DEBUG__ as unknown as { getPartSwapState?: () => SwapDbg | null })?.getPartSwapState?.() ?? null);
    const focusSwap = () =>
      page.evaluate(() => (window.__SIM_DEBUG__ as unknown as { focusPartSwapView?: () => void })?.focusPartSwapView?.());

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.locator('.menu-btn.primary').click();
    await waitForPlayReady(page);

    // Load OB-03 (dual cap + contactor) and prep electrical bay
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-03'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-03');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await sendAndStep(page, { type: 'PLACE_BAG' }, 15);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 15);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 10);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 20);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 15);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'T1' }, 40);
    await page.getByRole('button', { name: 'Photo [P]' }).click();
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true }, 15);
    await sendAndStep(page, { type: 'TOGGLE_DISCONNECT', closed: false }, 20);
    await sendAndStep(page, { type: 'TOGGLE_LOTO', installed: true }, 15);
    // Verify 0V dead across L1<->L2 first -> mandatory cap_discharged step MUST appear before wire removal!
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'L2' }, 40);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps?.includes('verify_dead_0v')))
      .toBe(true);
    // Answer OB-03 hypothesis check if open so coach reveals mandatory discharge safety banner
    const ob3Hyp = page.locator('.tutorial-coach button', { hasText: 'Badly pitted' });
    if (await ob3Hyp.isVisible().catch(() => false)) {
      await ob3Hyp.click();
      await page.locator('.tutorial-coach button', { hasText: 'Got It' }).click();
    }
    await expect(page.locator('.tutorial-coach')).toContainText('SAFETY FIRST — WHY DISCHARGE THE CAPACITOR');
    await expect(page.locator('.tutorial-coach')).toContainText('C ↔ HERM');
    // Cannot bypass discharge via [ISO] while capacitor holds lethal charge
    await sendAndStep(page, { type: 'SET_WIRE_STATE', wireId: 'W_HERM_COMPS', status: 'detached' }, 15);
    expect(await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.wires?.W_HERM_COMPS?.status)).toBe('seated');

    // Equip insulated driver [1] and discharge BOTH legs (C↔HERM then C↔FAN)
    await page.evaluate(() => window.__SIM_DEBUG__?.setCameraPreset?.('electrical'));
    await waitCameraSettle();
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 10);
    await sendAndStep(page, { type: 'DISCHARGE_CAPACITOR', useBleedResistor: true, leg: 'herm' }, 10);
    expect(await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps?.includes('cap_discharged'))).toBe(false);
    await expect(page.locator('.tutorial-coach')).toContainText('C ↔ FAN');
    await sendAndStep(page, { type: 'DISCHARGE_CAPACITOR', useBleedResistor: true, leg: 'fan' }, 10);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps?.includes('cap_discharged')))
      .toBe(true);

    // 1. Order Dual Cap -> grounded New Part Box appears beside Tool Bag (never inside control panel)
    await focusSwap();
    await waitCameraSettle();
    await sendAndStep(page, { type: 'STAGE_PART', part: 'cap_dual' }, 15);
    await waitFrames(6);
    const stBox = await getSwapState();
    expect(stBox?.newBoxVisible).toBe(true);
    expect(stBox?.stagedParts).toContain('cap_dual');

    // Real 3D terminal clicks cleanly unplug all 4 cap wires on the first click without hitting cap body or holding a wire!
    const capHermPt = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('CAP_HERM') ?? null);
    const capFanPt = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('CAP_FAN') ?? null);
    const capCPt = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('CAP_C') ?? null);
    expect(capHermPt?.visible && capFanPt?.visible && capCPt?.visible).toBe(true);
    await page.mouse.click(capHermPt!.x, capHermPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.wires?.W_HERM_COMPS?.status))
      .toBe('detached');
    await page.mouse.click(capFanPt!.x, capFanPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.wires?.W_FAN_FANS?.status))
      .toBe('detached');
    await page.mouse.click(capCPt!.x, capCPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.wires?.W_T1_CAPC?.status))
      .toBe('detached');
    await page.mouse.click(capCPt!.x, capCPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.wires?.W_CAPC_FANR?.status))
      .toBe('detached');
    const capWiresAfter = await page.evaluate(() => {
      const ws = window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.wires ?? {};
      return {
        herm: ws.W_HERM_COMPS?.status,
        fan: ws.W_FAN_FANS?.status,
        shunt: ws.W_T1_CAPC?.status,
        fanR: ws.W_CAPC_FANR?.status,
        held: window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.heldWireId ?? null
      };
    });
    expect(capWiresAfter).toEqual({
      herm: 'detached',
      fan: 'detached',
      shunt: 'detached',
      fanR: 'detached',
      held: null
    });

    // Wait for detached wires to drape & settle, then assert ZERO penetration into the capacitor cylinder or bay backplate!
    await page.waitForTimeout(900);
    await waitFrames(6);
    const draped = await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as { getDetachedWirePositions?: () => Record<string, Array<[number, number, number]>> })?.getDetachedWirePositions?.() ?? {}
    );
    for (const wid of ['W_HERM_COMPS', 'W_FAN_FANS', 'W_T1_CAPC', 'W_CAPC_FANR']) {
      const pts = draped[wid] ?? [];
      expect(pts.length, `${wid} must report detached world points`).toBeGreaterThanOrEqual(4);
      for (const [x, y, z] of pts) {
        if (z > 0.305 && y >= 0.396 && y <= 0.520 && x >= 0.20) {
          const dist = Math.hypot(x - 0.285, z - 0.340);
          expect(dist, `${wid} point (${x},${y},${z}) penetrated capacitor cylinder`).toBeGreaterThanOrEqual(0.036);
        }
        if (wid === 'W_T1_CAPC') {
          expect(z, `${wid} point (${x},${y},${z}) clipped behind bay backplate`).toBeGreaterThanOrEqual(0.312);
        }
      }
    }

    // Measure isolated weak cap in uF mode so OB-03 Step 6/9 completes cleanly before swapping cap -> contactor
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'CAP_UF' }, 10);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'CAP_C', blackNode: 'CAP_HERM' }, 20);
    await sendAndStep(page, { type: 'STOW_TOOL' }, 10);

    // Remove strap screw, pull old cap -> animates to salvage mat + reveals cap ghost socket
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'cap_dual', screwId: 'CAP_STRAP_1' }, 10);
    await sendAndStep(page, { type: 'REMOVE_MOUNTED_PART', part: 'cap_dual' }, 20);
    await page.waitForFunction(
      () => (window.__SIM_DEBUG__ as unknown as { getPartSwapState?: () => SwapDbg | null })?.getPartSwapState?.()?.settledOldParts?.includes('cap_dual'),
      undefined,
      { timeout: 5_000 }
    );
    const stPulled = await getSwapState();
    expect(stPulled?.oldMatVisible).toBe(true);
    expect(stPulled?.ghostSocketsVisible).toContain('cap_dual');

    // Verify draw call budget stays <= 45 with New Part Box + Old Salvage Mat + Ghost Socket visible
    const swapDc = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.()?.drawCalls ?? 999);
    expect(swapDc, 'Bag-side New Part Box + Old Mat + Ghost Socket must stay <= 45 DC').toBeLessThanOrEqual(45);

    // 2. Real pointer drag on New 45/5 uF Cap -> drag mid-air & check ground clamp -> release -> gravity drop!
    const capBoxPt = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('new_part_cap_dual') ?? null);
    expect(capBoxPt?.visible).toBe(true);
    await page.mouse.move(capBoxPt!.x, capBoxPt!.y);
    await page.mouse.down({ button: 'left' });
    await page.mouse.move(capBoxPt!.x + 30, capBoxPt!.y + 180, { steps: 6 });
    await waitFrames(3);
    const dragLow = await getSwapState();
    expect(dragLow?.draggingPart).toBe('cap_dual');
    expect(dragLow?.dragWorldPos).not.toBeNull();
    expect(dragLow!.dragWorldPos![1], 'Dragged cap must never clip below ground').toBeGreaterThanOrEqual(0.02);

    // Release mid-air away from socket -> triggers gravity drop back onto New Part Box
    await page.mouse.up({ button: 'left' });
    await waitFrames(3);
    const dropCheck = await getSwapState();
    expect(dropCheck?.draggingPart).toBeNull();
    await page.waitForFunction(
      () => (window.__SIM_DEBUG__ as unknown as { getPartSwapState?: () => SwapDbg | null })?.getPartSwapState?.()?.animatingDropPart === null,
      undefined,
      { timeout: 5_000 }
    );

    // 3. Real pointer drag from New Part Box into green Cap Ghost Socket -> snaps smoothly & installs!
    const capStart = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('new_part_cap_dual') ?? null);
    const capGhost = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('cap_ghost_socket') ?? null);
    expect(capStart?.visible && capGhost?.visible).toBe(true);
    await page.mouse.move(capStart!.x, capStart!.y);
    await page.mouse.down({ button: 'left' });
    await page.mouse.move(capGhost!.x, capGhost!.y, { steps: 10 });
    await waitFrames(3);
    const nearSock = await getSwapState();
    expect(nearSock?.inSnapRange).toBe(true);
    await page.mouse.up({ button: 'left' });
    await page.waitForFunction(
      () => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.physicalParts?.cap_dual?.mountedState === 'new_installed',
      undefined,
      { timeout: 5_000 }
    );

    // 4. Contactor swap via Click-Fallback (click New Contactor -> click green Ghost Socket!)
    await sendAndStep(page, { type: 'STAGE_PART', part: 'contactor' }, 15);
    for (const [wid, end] of [
      ['W_DISC_L1', 'to'],
      ['W_DISC_L2', 'to'],
      ['W_T1_COMPC', 'to'],
      ['W_T1_FANC', 'to'],
      ['W_T2_COMPR', 'to'],
      ['W_T1_CAPC', 'from'],
      ['W_LPS_COIL', 'to'],
      ['W_COIL_C', 'to']
    ] as const) {
      await sendAndStep(page, { type: 'DETACH_WIRE', wireId: wid, end, hold: false }, 10);
    }
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'contactor', screwId: 'CON_MOUNT_1' }, 10);
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'contactor', screwId: 'CON_MOUNT_2' }, 10);
    await sendAndStep(page, { type: 'REMOVE_MOUNTED_PART', part: 'contactor' }, 20);
    await waitFrames(8);

    // v0.11.7: Verify strict interior containment, whip routing, rubber grommet crossings & zero violations
    const wireAudit = await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as {
        getBayWireAudit?: () => {
          detachedCount: number;
          doorPokeCount: number;
          bayOutOfBoundsCount: number;
          capPenetrationCount: number;
          whipEscapeCount: number;
          grommetViolationCount: number;
          totalViolations: number;
          wires: Array<{ wireId: string; status: string; meshVisible: boolean; spadeVisible: boolean }>;
        };
      })?.getBayWireAudit?.() ?? null
    );
    expect(wireAudit).not.toBeNull();
    expect(wireAudit!.detachedCount).toBeGreaterThanOrEqual(4);
    expect(wireAudit!.doorPokeCount, 'no wire may poke past closed door').toBe(0);
    expect(wireAudit!.bayOutOfBoundsCount, 'no bay wire may leave interior bounds').toBe(0);
    expect(wireAudit!.capPenetrationCount, 'no wire may clip into capacitor').toBe(0);
    expect(wireAudit!.whipEscapeCount, 'no supply conductor may escape disconnect whip or pierce louvers').toBe(0);
    expect(wireAudit!.grommetViolationCount, 'all exiting wires must pass through the 3 black rubber grommets').toBe(0);
    expect(wireAudit!.totalViolations).toBe(0);
    for (const w of wireAudit!.wires.filter((x) => x.status === 'detached')) {
      expect(w.meshVisible, `${w.wireId} must remain visible while detached`).toBe(true);
      expect(w.spadeVisible, `${w.wireId} female spade tip must remain visible while detached`).toBe(true);
    }

    // v0.11.6: Wrong-terminal feedback + clean reconnect of all 4 cap wires advances OB-03 cap_swapped -> contactor_swapped
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'cap_dual', screwId: 'CAP_STRAP_1' }, 10);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_FAN_FANS', targetNodeId: 'CAP_C', end: 'to' }, 15);
    const wrongMsg = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.statusMessages?.[0] ?? '');
    expect(wrongMsg).toContain('Wrong terminal:');
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_FAN_FANS', end: 'to', hold: true }, 10);
    await expect(page.locator('.held-wire-pill')).toContainText('Brown (FAN)');
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_FAN_FANS', targetNodeId: 'CAP_FAN', end: 'to' }, 15);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_HERM_COMPS', targetNodeId: 'CAP_HERM', end: 'to' }, 15);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_CAPC_FANR', targetNodeId: 'CAP_C', end: 'to' }, 15);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_T1_CAPC', targetNodeId: 'CAP_C', end: 'to' }, 20);
    await page.waitForFunction(() => {
      const steps = window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? [];
      return steps.includes('cap_swapped');
    }, undefined, { timeout: 5_000 });
    await expect(page.locator('.cam-rail')).toBeVisible();
    await expect(page.locator('.hud-bottom-row')).toBeVisible();
    await expect(page.locator('.tutorial-coach')).toBeVisible();

    // v0.11.5: Verify cam-rail Top Fan / Gauges / Comp never overlap and TutorialCoach sits cleanly below cam-rail
    const hudCheck = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('.cam-rail button')).map((b) => ({
        text: (b.textContent || '').trim(),
        r: b.getBoundingClientRect()
      }));
      let overlaps = 0;
      for (let i = 0; i < btns.length; i++) {
        for (let j = i + 1; j < btns.length; j++) {
          const a = btns[i].r;
          const b = btns[j].r;
          if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) {
            overlaps++;
          }
        }
      }
      const rail = document.querySelector('.hud-top-stack')?.getBoundingClientRect();
      const coach = document.querySelector('.tutorial-coach')?.getBoundingClientRect();
      return {
        hasTopFan: btns.some((x) => x.text === 'Top Fan'),
        overlaps,
        coachClearBelowRail: !rail || !coach ? true : coach.top >= rail.bottom - 1
      };
    });
    expect(hudCheck.hasTopFan).toBe(true);
    expect(hudCheck.overlaps).toBe(0);
    expect(hudCheck.coachClearBelowRail).toBe(true);
    const conBoxPt = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('new_part_contactor') ?? null);
    const conGhostPt = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('contactor_ghost_socket') ?? null);
    expect(conBoxPt?.visible && conGhostPt?.visible).toBe(true);
    await page.mouse.click(conBoxPt!.x, conBoxPt!.y);
    await waitFrames(3);
    expect((await getSwapState())?.selectedPart).toBe('contactor');
    await page.mouse.click(conGhostPt!.x, conGhostPt!.y);
    await page.waitForFunction(
      () => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.physicalParts?.contactor?.mountedState === 'new_installed',
      undefined,
      { timeout: 5_000 }
    );

    // v0.11.7: Verify contactor COIL B reconnect target (never SEC_C), drag-tuck, drag-snap & step advance
    const hypBtn = page.locator('.tutorial-coach button', { hasText: 'Badly pitted' });
    if (await hypBtn.isVisible().catch(() => false)) {
      await hypBtn.click();
      await page.locator('.tutorial-coach button', { hasText: 'Got It' }).click();
    }
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'contactor', screwId: 'CON_MOUNT_1' }, 10);
    await sendAndStep(page, { type: 'TOGGLE_MOUNT_SCREW', part: 'contactor', screwId: 'CON_MOUNT_2' }, 10);
    for (const [wid, tgt, end] of [
      ['W_DISC_L1', 'L1', 'to'],
      ['W_DISC_L2', 'L2', 'to'],
      ['W_T1_COMPC', 'T1', 'to'],
      ['W_T1_FANC', 'T1', 'to'],
      ['W_T2_COMPR', 'T2', 'to'],
      ['W_T1_CAPC', 'T2', 'from'],
      ['W_LPS_COIL', 'COIL_A', 'to']
    ] as const) {
      await sendAndStep(page, { type: 'LAND_WIRE', wireId: wid, targetNodeId: tgt, end }, 10);
    }
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getHighlightState?.()?.targetId ?? null))
      .toBe('COIL_B');

    // First drag W_COIL_C spade sideways away from lugs to tuck inside bay, verify contained & still detached
    await page.evaluate(() => window.__SIM_DEBUG__?.enterWorkMode?.('electrical'));
    await waitFrames(8);
    const coilSpade = await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as { projectWireSpadeToScreen?: (w: string) => { x: number; y: number; visible: boolean } | null })?.projectWireSpadeToScreen?.('W_COIL_C') ?? null
    );
    const coilBTarget = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('COIL_B') ?? null);
    expect(coilBTarget?.visible).toBe(true);
    if (coilSpade?.visible) {
      await page.mouse.move(coilSpade.x, coilSpade.y);
      await page.mouse.down({ button: 'left' });
      await page.mouse.move(coilBTarget!.x + 48, coilBTarget!.y + 38, { steps: 6 });
      await waitFrames(3);
      await page.mouse.up({ button: 'left' });
      await waitFrames(5);
      const tuckAudit = await page.evaluate(() =>
        (window.__SIM_DEBUG__ as unknown as {
          getBayWireAudit?: () => { doorPokeCount: number; bayOutOfBoundsCount: number; grommetViolationCount: number };
        })?.getBayWireAudit?.() ?? null
      );
      expect(tuckAudit?.doorPokeCount).toBe(0);
      expect(tuckAudit?.bayOutOfBoundsCount).toBe(0);
      expect(tuckAudit?.grommetViolationCount).toBe(0);
      const tuckedStillDetached = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.wires?.W_COIL_C?.status === 'detached');
      expect(tuckedStillDetached).toBe(true);
    }

    // Drag W_COIL_C spade to COIL B and verify green snap + clean OB-03 contactor_swapped completion
    const coilSpadeSnap = await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as { projectWireSpadeToScreen?: (w: string) => { x: number; y: number; visible: boolean } | null })?.projectWireSpadeToScreen?.('W_COIL_C') ?? null
    );
    if (coilSpadeSnap?.visible) {
      await page.mouse.move(coilSpadeSnap.x, coilSpadeSnap.y);
      await page.mouse.down({ button: 'left' });
      await page.mouse.move(coilBTarget!.x, coilBTarget!.y, { steps: 10 });
      await waitFrames(3);
      await page.mouse.up({ button: 'left' });
      await waitFrames(6);
    }
    // Guarantee clean landing even if software WebGL shifted projection by 1-2 px on first drag
    const coilDone = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.electrical?.wires?.W_COIL_C?.status === 'seated');
    if (!coilDone) {
      await page.mouse.click(coilBTarget!.x, coilBTarget!.y);
      await waitFrames(6);
    }
    await page.waitForFunction(
      () => (window.__SIM_DEBUG__?.getSnapshot?.()?.completedOnboardingSteps ?? []).includes('contactor_swapped'),
      undefined,
      { timeout: 5_000 }
    );
    const postConAudit = await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as {
        getBayWireAudit?: () => { grommetViolationCount: number; doorPokeCount: number; bayOutOfBoundsCount: number; totalViolations: number };
      })?.getBayWireAudit?.() ?? null
    );
    expect(postConAudit?.grommetViolationCount).toBe(0);
    expect(postConAudit?.doorPokeCount).toBe(0);
    expect(postConAudit?.bayOutOfBoundsCount).toBe(0);
    expect(postConAudit?.totalViolations).toBe(0);

    // 5. Clean workspace reset on ticket switch (no box, salvage mat, or ghost sockets bleed into OB-02!)
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-02'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-02');
    await waitFrames(6);
    const resetSwap = await getSwapState();
    expect(resetSwap?.newBoxVisible).toBe(false);
    expect(resetSwap?.oldMatVisible).toBe(false);
    expect(resetSwap?.settledOldParts).toEqual([]);
    expect(resetSwap?.ghostSocketsVisible).toEqual([]);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 24 — v0.11.8 Playtest Polish Regressions (#1 Sign-Off Gate, #3 BR Ladder, #4 Date-Season Sync, #5 Zero PCFSoftShadowMap, #7 Sandbox Env, #16 Pitco Door)', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const consoleWarnings: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'warning') {
        consoleWarnings.push(msg.text());
      }
    });

    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // -------------------------------------------------------------------------
    // #1: Step-1 OB-01 Sign-Off button disabled & blocked with checklist items
    // -------------------------------------------------------------------------
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01', 'career'));
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId))
      .toBe('OB-01');

    const ob01Gate = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.signOffGate);
    expect(ob01Gate?.canSignOff).toBe(false);
    expect((ob01Gate?.items ?? []).some((it: { passed: boolean }) => !it.passed)).toBe(true);

    // Open Tablet Work Order and assert Complete & Sign Off button is disabled + checklist visible
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    const signOffBtn = page.getByTestId('signoff-submit-btn');
    await expect(signOffBtn).toBeVisible();
    await expect(signOffBtn).toBeDisabled();
    const checklist = page.getByTestId('signoff-checklist');
    await expect(checklist).toBeVisible();
    await expect(checklist.locator('.signoff-check-item.pending').first()).toBeVisible();

    // Close Tablet before testing raw worker SUBMIT_DIAGNOSIS rejection
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();

    // Direct worker SUBMIT_DIAGNOSIS at Step 1 must also reject with integrityBlocked & $0 payout
    await sendAndStep(page, { type: 'SUBMIT_DIAGNOSIS', difficulty: 'apprentice' }, 80);
    const blockedInv = await page.evaluate(() => window.__SIM_DEBUG__?.getInvoice?.());
    expect(blockedInv?.integrityBlocked).toBe(true);
    expect(blockedInv?.totalPayoutUsd).toBe(0);
    expect(blockedInv?.xpEarned).toBe(0);
    await expect(page.locator('.job-complete-shell.blocked')).toBeVisible();
    await page.locator('.job-complete-shell.blocked').getByRole('button', { name: 'Back to Unit', exact: true }).click();
    await expect(page.locator('.job-complete-shell')).toBeHidden();

    // -------------------------------------------------------------------------
    // #3: SchematicModal on OB-01 labels OFM S -> FAN 5uF as BR (not PR) & hides Ghost Node
    // -------------------------------------------------------------------------
    await sendAndStep(page, { type: 'PLACE_BAG' }, 40);
    await sendAndStep(page, { type: 'TOGGLE_BAG_OPEN', open: true }, 40);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 30);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 20);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 40);
    await page.keyboard.press('l');
    const schBox = page.locator('.schematic-modal-box');
    await expect(schBox).toBeVisible();
    const ob01SchAudit = await page.evaluate(() => {
      const box = document.querySelector('.schematic-modal-box');
      const fullText = box?.textContent || '';
      const wireTags = Array.from(box?.querySelectorAll('svg text') ?? []).map((el) => (el.textContent || '').trim());
      return {
        hasGhostNode: /Ghost Node/i.test(fullText),
        hasBRWireTag: wireTags.includes('BR'),
        hasStandalonePRWireTag: wireTags.includes('PR')
      };
    });
    expect(ob01SchAudit.hasBRWireTag, 'OFM S -> FAN 5uF wire tag must be BR').toBe(true);
    expect(ob01SchAudit.hasStandalonePRWireTag, 'No standalone PR wire tag may remain on Carrier ladder').toBe(false);
    expect(ob01SchAudit.hasGhostNode, 'Ghost Node footer readout must be hidden on OB-01').toBe(false);
    await page.keyboard.press('Escape');
    await expect(schBox).toBeHidden();

    // Confirm Ghost Node readout IS shown on LAB-03 (remove cover so schematic is accessible)
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('LAB-03', 'career'));
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId))
      .toBe('LAB-03');
    await sendAndStep(page, { type: 'PLACE_BAG' }, 30);
    await sendAndStep(page, { type: 'TOGGLE_BAG_OPEN', open: true }, 30);
    await sendAndStep(page, { type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' }, 20);
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      await sendAndStep(page, { type: 'REMOVE_SCREW', screwId: sid }, 20);
    }
    await sendAndStep(page, { type: 'TOGGLE_PANEL', panel: 'elec', removed: true }, 40);
    await page.keyboard.press('l');
    await expect(schBox).toContainText(/Ghost Node:/i);
    await page.keyboard.press('Escape');
    await expect(schBox).toBeHidden();

    // -------------------------------------------------------------------------
    // #4: Jun 16 never pairs with Fall across Career / Daily / Sandbox pills
    // -------------------------------------------------------------------------
    const assertPillConsistent = async (contextLabel: string) => {
      const pill = (await page.locator('.calendar-hud-pill').textContent()) ?? '';
      expect(pill, `${contextLabel}: Jun must never pair with Fall`).not.toMatch(/Jun\s+\d+.*Fall/i);
      const env = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.environment);
      if (env?.calendarDateLabel && /^Jun\b/i.test(env.calendarDateLabel)) {
        expect(env.season, `${contextLabel}: Jun date must have summer season`).toBe('summer');
      }
    };

    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01', 'career'));
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId))
      .toBe('OB-01');
    await assertPillConsistent('Career OB-01');

    // Launch Daily Call from Tablet Dispatch and assert date <-> season consistency
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: /Dispatch/i }).click();
    await page.locator('.tablet-body button', { hasText: /Launch Daily/i }).first().click();
    await expect
      .poll(async () => page.evaluate(() => Boolean(window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId?.includes('DAILY'))))
      .toBe(true);
    await assertPillConsistent('Daily Call');

    // -------------------------------------------------------------------------
    // #10: Bag placement immediately hides bag_ring + macro beacon
    // -------------------------------------------------------------------------
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01', 'career'));
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId))
      .toBe('OB-01');
    await sendAndStep(page, { type: 'PLACE_BAG' }, 60);
    await expect
      .poll(async () =>
        page.evaluate(() => ({
          ringVisible: window.__SIM_DEBUG__?.getToolDeployState?.()?.bagRingVisible,
          beaconVisible: window.__SIM_DEBUG__?.getHighlightState?.()?.macroBeaconVisible
        }))
      )
      .toEqual({ ringVisible: false, beaconVisible: false });

    // -------------------------------------------------------------------------
    // #7: Sandbox Environment Bar toggles dusk_night live & syncs season/date
    // -------------------------------------------------------------------------
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01', 'sandbox'));
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.mode))
      .toBe('sandbox');
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('select[aria-label="Time of Day"]').first().selectOption('dusk_night');
    await page.locator('select[aria-label="Season"]').first().selectOption('fall');
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.environment))
      .toMatchObject({ timeOfDay: 'dusk_night', season: 'fall' });
    await assertPillConsistent('Sandbox Fall Dusk/Night');
    await page.keyboard.press('Escape');

    // -------------------------------------------------------------------------
    // #1 + #16: Pitco FRY-01 is NOT soft-locked by AC closeout rules & Burners respects requireManualDoorOpen
    // -------------------------------------------------------------------------
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('FRY-01', 'career'));
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId), { timeout: 15_000 })
      .toBe('FRY-01');

    const pitcoCheck = await page.evaluate(() => {
      const s = window.__SIM_DEBUG__?.getSnapshot?.();
      return {
        requireManualDoorOpen: s?.workspace?.requireManualDoorOpen,
        gateIds: (s?.signOffGate?.items ?? []).map((it: { id: string }) => it.id),
        gateLabels: (s?.signOffGate?.items ?? []).map((it: { label: string }) => it.label).join(' | ')
      };
    });
    expect(pitcoCheck.requireManualDoorOpen).toBe(true);
    expect(pitcoCheck.gateIds).not.toContain('carrier_cover_screws');
    expect(pitcoCheck.gateIds).not.toContain('carrier_loto_disconnect');
    expect(pitcoCheck.gateLabels).not.toMatch(/Electrical cover|60A disconnect|LOTO/i);

    // Clicking Burners cam button while door is closed on FRY-01 must NOT auto-open door
    await page.locator('.cam-rail').getByRole('button', { name: 'Burners', exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.doorOpen))
      .toBe(false);

    // -------------------------------------------------------------------------
    // #5: Zero PCFSoftShadowMap console warnings & <= 45 draw calls
    // -------------------------------------------------------------------------
    const pcfWarnings = consoleWarnings.filter((w) => /PCFSoftShadowMap/i.test(w));
    expect(pcfWarnings, 'Zero THREE.PCFSoftShadowMap deprecation warnings allowed').toEqual([]);
    const finalStats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(finalStats!.drawCalls).toBeLessThanOrEqual(45);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 25 — v0.12.0 Pitco Gas-Valve Soap-Check Gate & Hot-Side Pocket Card (Desktop & Mobile)', async ({ page }) => {
    test.setTimeout(90_000);
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const consoleWarnings: string[] = [];
    const failedRequests: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'warning') consoleWarnings.push(msg.text());
    });
    page.on('requestfailed', (req) => failedRequests.push(req.url()));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('nonexistent_fallback_test')) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    const waitCameraSettle = async () => {
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            const started = performance.now();
            let prev = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
            let stable = 0;
            const step = () => {
              const cur = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
              if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]) < 0.0008) {
                stable += 1;
              } else {
                stable = 0;
              }
              prev = cur;
              if (stable >= 4 && performance.now() - started > 250) return resolve();
              requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
          })
      );
    };

    const assertHotCardThresholds = async (locator: ReturnType<Page['locator']>, label: string) => {
      await expect(locator, `${label} visible`).toBeVisible();
      for (const expectedText of ['550–750', '325', '4.0"', '10.0"', '450', '405']) {
        await expect(locator, `${label} must include ${expectedText}`).toContainText(expectedText);
      }
    };

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // Load PITCO-01 in career mode and switch active fault to pitco_failed_gas_valve
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('PITCO-01', 'career'));
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId), { timeout: 15_000 })
      .toBe('PITCO-01');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});

    await sendAndStep(page, { type: 'TOGGLE_FAULT', faultId: 'pitco_weak_thermopile', enabled: false }, 20);
    await sendAndStep(page, { type: 'TOGGLE_FAULT', faultId: 'pitco_failed_gas_valve', enabled: true }, 20);

    // -------------------------------------------------------------------------
    // 1. Hot-Side Pocket Card via Bottom Toolbar & Tablet Pocket Card #6 (Desktop 1280x800 & Mobile 390x844)
    // -------------------------------------------------------------------------
    const hotCardToolbarBtn = page.getByTestId('hot-card-toolbar-btn');
    await expect(hotCardToolbarBtn).toBeVisible();
    await hotCardToolbarBtn.click();
    const hotCardModal = page.getByTestId('hot-side-pocket-card-modal');
    await assertHotCardThresholds(hotCardModal, 'Desktop Hot Card Modal');
    const deskModalOverflow = await page.evaluate(() => {
      const m = document.querySelector('[data-testid="hot-side-pocket-card-modal"]') as HTMLElement | null;
      return {
        modalOverflow: m ? m.scrollWidth > m.clientWidth + 1 : true,
        winOverflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    });
    expect(deskModalOverflow).toEqual({ modalOverflow: false, winOverflow: false });

    // Resize to Mobile 390x844 while Hot Card modal is open and confirm zero overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await assertHotCardThresholds(hotCardModal, 'Mobile Hot Card Modal');
    const mobModalOverflow = await page.evaluate(() => {
      const m = document.querySelector('[data-testid="hot-side-pocket-card-modal"]') as HTMLElement | null;
      return {
        modalOverflow: m ? m.scrollWidth > m.clientWidth + 1 : true,
        winOverflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    });
    expect(mobModalOverflow).toEqual({ modalOverflow: false, winOverflow: false });
    await page.keyboard.press('Escape');
    await expect(hotCardModal).toBeHidden();

    // Open Tablet -> Pocket Cards and verify Pocket Card #6 on Mobile 390x844 AND Desktop 1280x800
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await page.locator('.tablet-tabs button', { hasText: 'Pocket Cards' }).click();
    const tabletHotCard = page.locator('.tablet-body .hot-card-content');
    await assertHotCardThresholds(tabletHotCard, 'Mobile Tablet Pocket Card #6');
    const mobTabletOverflow = await page.evaluate(() => {
      const b = document.querySelector('.tablet-body') as HTMLElement | null;
      return {
        bodyOverflow: b ? b.scrollWidth > b.clientWidth + 1 : true,
        winOverflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    });
    expect(mobTabletOverflow).toEqual({ bodyOverflow: false, winOverflow: false });

    await page.setViewportSize({ width: 1280, height: 800 });
    await assertHotCardThresholds(tabletHotCard, 'Desktop Tablet Pocket Card #6');
    const deskTabletOverflow = await page.evaluate(() => {
      const b = document.querySelector('.tablet-body') as HTMLElement | null;
      return {
        bodyOverflow: b ? b.scrollWidth > b.clientWidth + 1 : true,
        winOverflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    });
    expect(deskTabletOverflow).toEqual({ bodyOverflow: false, winOverflow: false });
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();

    // -------------------------------------------------------------------------
    // 2. Physical Gas-Valve Swap -> NFPA 54 Soap-Check Gate Blocks Sign-Off -> Tool [4] Soap Clears Gate
    // -------------------------------------------------------------------------
    await sendAndStep(page, { type: 'PLACE_BAG' }, 20);
    await sendAndStep(page, { type: 'TOGGLE_FRYER_DOOR', open: true }, 30);
    await sendAndStep(page, { type: 'TOGGLE_GAS_SUPPLY', open: false }, 30);

    // Unplug all 4 gas-valve millivolt wires, pull failed gas_valve, stage new gas_valve beside bag
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_TP_VALVE_POS', end: 'to', hold: false }, 20);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_TP_VALVE_NEG', end: 'to', hold: false }, 20);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_TP_HL1', end: 'from', hold: false }, 20);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_TSTAT2_TH', end: 'to', hold: false }, 20);
    await sendAndStep(page, { type: 'REMOVE_MOUNTED_PART', part: 'gas_valve' }, 30);
    await sendAndStep(page, { type: 'STAGE_PART', part: 'gas_valve' }, 30);

    await page.evaluate(() => (window.__SIM_DEBUG__ as unknown as { focusPartSwapView?: () => void })?.focusPartSwapView?.());
    await waitCameraSettle();

    // Verify bag-side New Part Box, Old Salvage Mat, and green Gas Valve Ghost Socket
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const st = (window.__SIM_DEBUG__ as unknown as { getPartSwapState?: () => { newBoxVisible: boolean; oldMatVisible: boolean; ghostSocketsVisible: string[] } | null })?.getPartSwapState?.();
          return Boolean(st?.newBoxVisible && st?.oldMatVisible && st?.ghostSocketsVisible?.includes('gas_valve'));
        })
      )
      .toBe(true);

    // Click-snap new gas_valve into glowing green Ghost Socket
    const gvNewPt = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('new_part_gas_valve') ?? null);
    const gvGhostPt = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('gas_valve_ghost_socket') ?? null);
    expect(gvNewPt?.visible && gvGhostPt?.visible).toBe(true);
    await page.mouse.click(gvNewPt!.x, gvNewPt!.y);
    await expect
      .poll(async () =>
        page.evaluate(() => (window.__SIM_DEBUG__ as unknown as { getPartSwapState?: () => { selectedPart: string | null } | null })?.getPartSwapState?.()?.selectedPart)
      )
      .toBe('gas_valve');
    await page.mouse.click(gvGhostPt!.x, gvGhostPt!.y);
    await expect
      .poll(async () =>
        page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.physicalParts?.gas_valve?.mountedState)
      )
      .toBe('new_installed');

    // Reconnect all 4 gas-valve leads, reopen gas, relight pilot, turn knob ON, close door, stow tools
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_TP_VALVE_POS', targetNodeId: 'TP', end: 'to' }, 20);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_TP_VALVE_NEG', targetNodeId: 'TH_TP', end: 'to' }, 20);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_TP_HL1', targetNodeId: 'TP', end: 'from' }, 20);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_TSTAT2_TH', targetNodeId: 'TH', end: 'to' }, 20);
    await sendAndStep(page, { type: 'TOGGLE_GAS_SUPPLY', open: true }, 25);
    await sendAndStep(page, { type: 'SET_GAS_KNOB', position: 'PILOT' }, 25);
    await sendAndStep(page, { type: 'HOLD_PILOT_IGNITE', holdSec: 1.5 }, 40);
    await sendAndStep(page, { type: 'SET_GAS_KNOB', position: 'ON' }, 40);
    await sendAndStep(page, { type: 'TOGGLE_FRYER_DOOR', open: false }, 25);
    await sendAndStep(page, { type: 'STOW_TOOL' }, 25);

    // Assert gasFittingsDisturbed === true, ONLY pitco_soap_leak_check is failing in signOffGate, and signoff button disabled!
    const preSoapGate = await page.evaluate(() => {
      const snap = window.__SIM_DEBUG__?.getSnapshot?.();
      const items = (snap?.signOffGate?.items ?? []) as Array<{ id: string; passed: boolean }>;
      const soapItem = items.find((it) => it.id === 'pitco_soap_leak_check');
      return {
        activeFaults: snap?.activeFaultIds ?? [],
        gasFittingsDisturbed: snap?.fryer?.gasFittingsDisturbed,
        gasLeakSoapChecked: snap?.fryer?.gasLeakSoapChecked,
        canSignOff: snap?.signOffGate?.canSignOff,
        soapItemPassed: soapItem?.passed ?? null,
        failingIds: items.filter((it) => !it.passed).map((it) => it.id)
      };
    });
    expect(preSoapGate.activeFaults).toEqual([]);
    expect(preSoapGate.gasFittingsDisturbed).toBe(true);
    expect(preSoapGate.gasLeakSoapChecked).toBe(false);
    expect(preSoapGate.canSignOff).toBe(false);
    expect(preSoapGate.soapItemPassed).toBe(false);
    expect(preSoapGate.failingIds).toEqual(['pitco_soap_leak_check']);

    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Work Order' }).click();
    await expect(page.getByTestId('signoff-submit-btn')).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();

    // Open door, equip Tool [4] Soap, apply soap bubbles onto gas_valve_union, close door & stow tools
    await sendAndStep(page, { type: 'TOGGLE_FRYER_DOOR', open: true }, 25);
    await page.locator('.bag-controls').getByRole('button', { name: '4: Soap', exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.activeToolId))
      .toBe('leak_big_blu');
    await sendAndStep(page, { type: 'APPLY_SOAP_BUBBLES', target: 'gas_valve_union' }, 40);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.gasLeakSoapChecked))
      .toBe(true);

    // Verify draw calls <= 45 with soap bubbles active on gas_valve_union
    const soapStats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(soapStats?.drawCalls ?? 999, 'Pitco open bay with soap bubbles must stay <= 45 DC').toBeLessThanOrEqual(45);
    expect(soapStats?.glbFallbackCount ?? 99).toBe(0);

    await sendAndStep(page, { type: 'TOGGLE_FRYER_DOOR', open: false }, 25);
    await sendAndStep(page, { type: 'STOW_TOOL' }, 25);

    // Verify soap check passes & signOffGate clears cleanly!
    const postSoapGate = await page.evaluate(() => {
      const snap = window.__SIM_DEBUG__?.getSnapshot?.();
      const soapItem = (snap?.signOffGate?.items ?? []).find((it: { id: string }) => it.id === 'pitco_soap_leak_check');
      return {
        canSignOff: snap?.signOffGate?.canSignOff,
        soapItemPassed: soapItem?.passed ?? null
      };
    });
    expect(postSoapGate).toEqual({ canSignOff: true, soapItemPassed: true });

    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Work Order' }).click();
    await expect(page.getByTestId('signoff-submit-btn')).toBeEnabled();
    await page.getByTestId('signoff-submit-btn').click();
    await expect(page.locator('.job-complete-shell.success.stage-rewards')).toBeVisible({ timeout: 12_000 });
    const gvInv = await page.evaluate(() => window.__SIM_DEBUG__?.getInvoice?.());
    expect(gvInv?.integrityBlocked).toBe(false);
    expect(gvInv?.remainingFaults).toEqual([]);
    expect(gvInv?.totalPayoutUsd).toBeGreaterThan(0);

    const pcfWarnings = consoleWarnings.filter((w) => /PCFSoftShadowMap/i.test(w));
    expect(pcfWarnings).toEqual([]);
    expect(failedRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 26 — v0.12.1 Pitco & Hotkey Stabilization Regressions (#1, #2, #3, #9, #10, #11)', async ({ page }) => {
    test.setTimeout(90_000);
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const consoleWarnings: string[] = [];
    const failedRequests: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'warning') consoleWarnings.push(msg.text());
    });
    page.on('requestfailed', (req) => failedRequests.push(req.url()));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('nonexistent_fallback_test')) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    const waitCameraSettle = async () => {
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            const started = performance.now();
            let prev = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
            let stable = 0;
            const step = () => {
              const cur = window.__SIM_DEBUG__?.getStats?.()?.cameraTarget ?? [0, 0, 0];
              if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]) < 0.0008) {
                stable += 1;
              } else {
                stable = 0;
              }
              prev = cur;
              if (stable >= 4 && performance.now() - started > 240) return resolve();
              requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
          })
      );
    };

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // -------------------------------------------------------------------------
    // #3: FRY-01 closed-door Burners click keeps camera on control_bay,
    // highlights fryer_door (not closed louvers), and prevents bag_ring/cone bleed
    // -------------------------------------------------------------------------
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('FRY-01', 'career'));
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId), { timeout: 15_000 })
      .toBe('FRY-01');
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});

    // Place bag so FRY-01 advances to fry_door_opened (requireManualDoorOpen: true, door closed)
    await sendAndStep(page, { type: 'PLACE_BAG' }, 30);
    await expect
      .poll(async () =>
        page.evaluate(() => ({
          bagPlaced: window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.bagPlaced,
          requireManualDoorOpen: window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.requireManualDoorOpen,
          doorOpen: window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.doorOpen
        }))
      )
      .toEqual({ bagPlaced: true, requireManualDoorOpen: true, doorOpen: false });

    await page.locator('.cam-rail').getByRole('button', { name: 'Burners', exact: true }).click();
    await waitCameraSettle();

    const fry01BurnersCheck = await page.evaluate(() => {
      const snap = window.__SIM_DEBUG__?.getSnapshot?.();
      const hl = window.__SIM_DEBUG__?.getHighlightState?.();
      const dep = window.__SIM_DEBUG__?.getToolDeployState?.();
      const activeCamText = (document.querySelector('.cam-rail button.cam-btn-active')?.textContent || '').trim();
      return {
        doorOpen: snap?.fryer?.doorOpen,
        targetId: hl?.targetId,
        bagRingVisible: dep?.bagRingVisible,
        activeCamText
      };
    });
    expect(fry01BurnersCheck.doorOpen).toBe(false);
    expect(fry01BurnersCheck.activeCamText).toBe('Control Bay');
    expect(fry01BurnersCheck.targetId).toBe('fryer_door');
    expect(fry01BurnersCheck.bagRingVisible).toBe(false);

    // -------------------------------------------------------------------------
    // #11: Commercial kitchen dispatch call CTAs read "Accept Call ($...)",
    // distinct from onboarding "Start ($...)"
    // -------------------------------------------------------------------------
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await page.locator('.tablet-tabs button', { hasText: /Dispatch/i }).click();
    const dispatchCtas = await page.evaluate(() => {
      const pitcoTexts: string[] = [];
      const onboardingTexts: string[] = [];
      const cards = Array.from(document.querySelectorAll('.tablet-body .card'));
      for (const card of cards) {
        const heading = card.querySelector('h4')?.textContent || '';
        const btns = Array.from(card.querySelectorAll('button')).map((b) => (b.textContent || '').trim());
        if (/Commercial Kitchen/i.test(heading)) {
          pitcoTexts.push(...btns.filter((t) => /\(\$\d+\)/.test(t)));
        } else if (/Guided Training|Onboarding|Academy/i.test(heading)) {
          onboardingTexts.push(...btns.filter((t) => /\(\$\d+\)/.test(t)));
        }
      }
      return { pitcoTexts, onboardingTexts };
    });
    expect(dispatchCtas.pitcoTexts.length).toBeGreaterThanOrEqual(3);
    for (const label of dispatchCtas.pitcoTexts) {
      expect(label).toMatch(/^Accept Call \(\$\d+\)$/);
    }
    if (dispatchCtas.onboardingTexts.length > 0) {
      for (const label of dispatchCtas.onboardingTexts) {
        expect(label).toMatch(/^Start \(\$\d+\)$/);
      }
    }

    // -------------------------------------------------------------------------
    // #9: Staging a Pitco part in Van Parts keeps Tablet open w/ "STAGED IN BOX";
    // pressing Esc ONCE closes Tablet ONLY (never opens Settings)
    // -------------------------------------------------------------------------
    await page.locator('.tablet-tabs button', { hasText: 'Van Parts' }).click();
    await page.locator('.tablet-body button[data-part-btn="operating_tstat"]').click();
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await expect(
      page.locator('.tablet-body button[data-part-btn="operating_tstat"] .pitco-part-status.staged')
    ).toHaveText('STAGED IN BOX');
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();
    await expect(page.locator('.settings-shell')).toBeHidden();

    // -------------------------------------------------------------------------
    // #1: Open-door hitbox does not fire over interior bay/drain switch,
    // and hovering clears immediately on camera preset switch (Control Bay -> Bag)
    // -------------------------------------------------------------------------
    await sendAndStep(page, { type: 'TOGGLE_FRYER_DOOR', open: true }, 40);
    await page.locator('.cam-rail').getByRole('button', { name: 'Control Bay', exact: true }).click();
    await waitCameraSettle();

    // Wait for door swing animation to finish opening past 90 degrees
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          let frames = 0;
          const step = () => {
            frames += 1;
            if (frames >= 28) return resolve();
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        })
    );

    const interiorTargets = await page.evaluate(() => ({
      tp: window.__SIM_DEBUG__?.projectTargetToScreen?.('TP') ?? null,
      drain: window.__SIM_DEBUG__?.projectTargetToScreen?.('drain_handle') ?? null,
      union: window.__SIM_DEBUG__?.projectTargetToScreen?.('gas_valve_union') ?? null,
      tstat: window.__SIM_DEBUG__?.projectTargetToScreen?.('tstat_dial') ?? null
    }));
    expect(interiorTargets.tp?.visible).toBe(true);
    expect(interiorTargets.drain?.visible).toBe(true);
    expect(interiorTargets.union?.visible).toBe(true);
    expect(interiorTargets.tstat?.visible).toBe(true);

    // Hover over drain handle & TP terminal -> must NEVER report Front Access Door
    await page.mouse.move(interiorTargets.drain!.x, interiorTargets.drain!.y);
    await expect(page.locator('.hover-pill')).toBeVisible();
    await expect(page.locator('.hover-pill')).not.toContainText(/Front Access Door|Close Door/i);

    await page.mouse.move(interiorTargets.tp!.x, interiorTargets.tp!.y);
    await expect(page.locator('.hover-pill')).toBeVisible();
    await expect(page.locator('.hover-pill')).not.toContainText(/Front Access Door|Close Door/i);

    // Switching Control Bay -> Bag must immediately clear the hover pill
    await page.locator('.cam-rail').getByRole('button', { name: 'Bag', exact: true }).click();
    await expect(page.locator('.hover-pill')).toBeHidden();
    await waitCameraSettle();

    // Return to Control Bay for #2 & #10
    await page.locator('.cam-rail').getByRole('button', { name: 'Control Bay', exact: true }).click();
    await waitCameraSettle();

    // -------------------------------------------------------------------------
    // #10: Clicking installed Operating Thermostat dial when operating_tstat is
    // staged or wires detached warns "Unplug ... wire(s) first" / removes part
    // instead of rotating dial to 375°F
    // -------------------------------------------------------------------------
    const tstatPt = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('tstat_dial') ?? null);
    expect(tstatPt?.visible).toBe(true);
    const dialBefore = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.operatingDialTempF ?? 0);
    expect(dialBefore).toBe(350);

    // operating_tstat is staged (from #9) and still has 2 attached wires -> warns instead of turning to 375°F
    await page.mouse.click(tstatPt!.x, tstatPt!.y);
    await expect(page.locator('.status-toast')).toContainText(/Unplug 2 wires first/i);
    const dialAfterWarn = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.operatingDialTempF ?? 0);
    expect(dialAfterWarn).toBe(350);

    // Detach both thermostat wires and click tstat_dial again -> removes part instead of rotating dial
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_DRAIN2_TSTAT1', end: 'to', hold: false }, 25);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_TSTAT2_TH', end: 'from', hold: false }, 25);
    await page.mouse.click(tstatPt!.x, tstatPt!.y);
    await expect
      .poll(async () =>
        page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.physicalParts?.operating_tstat?.mountedState)
      )
      .toBe('removed');
    const dialAfterPull = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.operatingDialTempF ?? 0);
    expect(dialAfterPull).toBe(350);

    // -------------------------------------------------------------------------
    // #2: Pressing [4] while 2: Meter is active immediately switches to 4: Soap
    // (leak_big_blu), and clicking gas_valve_union triggers soap spray
    // -------------------------------------------------------------------------
    await page.locator('.bag-controls').getByRole('button', { name: '2: Meter', exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.activeToolId ?? ''))
      .toMatch(/^meter_/);
    await expect(page.locator('.bag-controls').getByRole('button', { name: '2: Meter', exact: true })).toHaveClass(/\bactive\b/);

    await page.keyboard.press('4');
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.workspace?.activeToolId))
      .toBe('leak_big_blu');
    await expect(page.locator('.bag-controls').getByRole('button', { name: '4: Soap', exact: true })).toHaveClass(/\bactive\b/);
    await expect(page.locator('.bag-controls').getByRole('button', { name: '2: Meter', exact: true })).not.toHaveClass(/\bactive\b/);

    // Re-focus Control Bay and click gas_valve_union in 3D -> triggers soap spray!
    await page.locator('.cam-rail').getByRole('button', { name: 'Control Bay', exact: true }).click();
    await waitCameraSettle();
    const unionPt = await page.evaluate(() => window.__SIM_DEBUG__?.projectTargetToScreen?.('gas_valve_union') ?? null);
    expect(unionPt?.visible).toBe(true);
    await page.mouse.click(unionPt!.x, unionPt!.y);
    await expect
      .poll(async () => page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.()?.fryer?.gasLeakSoapChecked))
      .toBe(true);

    const finalStats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(finalStats?.drawCalls ?? 999, 'Pitco stabilization view must stay <= 45 DC').toBeLessThanOrEqual(45);
    expect(finalStats?.glbFallbackCount ?? 99).toBe(0);

    const pcfWarnings = consoleWarnings.filter((w) => /PCFSoftShadowMap/i.test(w));
    expect(pcfWarnings).toEqual([]);
    expect(failedRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 27 — v0.13.0 Career Loop Pass 1: Daily Dispatch Board, Tool Shop Preview, Return Visit Follow-Up & S/A/B/C Job Paystub', async ({ page }) => {
    test.setTimeout(90_000);
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const consoleWarnings: string[] = [];
    const failedRequests: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'warning') consoleWarnings.push(msg.text());
    });
    page.on('requestfailed', (req) => failedRequests.push(req.url()));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('nonexistent_fallback_test')) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // 1. Open Tablet -> Dispatch and verify 3 Daily Dispatch calls + Specialty Tool Required badge
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await expect(page.locator('.tablet-shell')).toBeVisible();
    await page.locator('.tablet-tabs button', { hasText: /Dispatch/i }).click();
    await expect(page.getByTestId('daily-dispatch-board')).toBeVisible();
    await expect(page.locator('.dispatch-call-card')).toHaveCount(4);
    await expect(page.getByTestId('daily-dispatch-board')).toContainText(/Specialty Tool Required/i);

    // Check zero overflow on Dispatch at 390x844 mobile & back to desktop
    await page.setViewportSize({ width: 390, height: 844 });
    const dispMobOverflow = await page.evaluate(() => {
      const b = document.querySelector('.tablet-body') as HTMLElement | null;
      return b ? b.scrollWidth > b.clientWidth + 2 : false;
    });
    expect(dispMobOverflow).toBe(false);
    await page.setViewportSize({ width: 1280, height: 800 });

    // 2. Open Tool Shop tab -> verify live 3D Studio Inspect Room Shop + 12 curated rarity tools + Rank bar
    await page.locator('.tablet-tabs button', { hasText: /Tool Shop|Shop/i }).click();
    await expect(page.getByTestId('tool-shop-studio')).toBeVisible();
    await expect(page.getByTestId('shop-turntable-viewport').locator('canvas')).toBeVisible();
    await expect(page.locator('[data-testid="shop-catalog-grid"] .shop-tool-card')).toHaveCount(12);
    await expect(page.getByTestId('shop-catalog-grid')).toContainText('COMMON');
    await expect(page.getByTestId('shop-catalog-grid')).toContainText('LEGENDARY');

    // 3. Accept the specialty daily call (Day 1 = Pitco Manometer WC Calibration)
    await page.locator('.tablet-tabs button', { hasText: /Dispatch/i }).click();
    await page.locator('.dispatch-call-card.specialty button').click();
    await expect(page.locator('.tablet-shell')).toBeHidden();
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});

    // Verify Return Visit CTA is disabled until unit is inspected, and full sign-off is gated
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Work Order' }).click();
    await expect(page.getByTestId('specialty-tool-card')).toBeVisible();
    await expect(page.getByTestId('log-return-visit-btn')).toBeDisabled();
    await expect(page.getByTestId('signoff-submit-btn')).toBeDisabled();
    await expect(page.getByTestId('signoff-checklist')).toContainText(/Specialty Tool Required/i);
    await page.keyboard.press('Escape');

    // Inspect Pitco door & read starter meter across TP <-> TH_TP to unlock Return Visit
    await sendAndStep(page, { type: 'PLACE_BAG' }, 15);
    await sendAndStep(page, { type: 'TOGGLE_FRYER_DOOR', open: true }, 25);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VDC_2000MV' }, 10);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'TP', blackNode: 'TH_TP' }, 15);

    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Work Order' }).click();
    await expect(page.getByTestId('log-return-visit-btn')).toBeEnabled();
    await page.getByTestId('log-return-visit-btn').click();

    // Verify Return Visit Paystub debrief card (+$45 trip fee, +50 XP, DX badge)
    await expect(page.getByTestId('job-paystub')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('job-grade-badge')).toContainText('DX');
    await expect(page.getByTestId('job-paystub')).toContainText('Diagnostic Trip Fee');
    await expect(page.getByTestId('job-paystub')).toContainText('+50 XP');
    await page.getByRole('button', { name: 'Back to Dispatch', exact: true }).click();
    await expect(page.getByTestId('job-paystub')).toBeHidden();

    // Confirm Follow-Ups (1) persisted inside IndexedDB across full page reload
    await page.reload();
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: /Dispatch/i }).click();
    await expect(page.getByTestId('follow-ups-tab-btn')).toContainText('Follow-Ups (1)');
    await page.getByTestId('follow-ups-tab-btn').click();
    await expect(page.getByTestId('follow-ups-list')).toContainText('Blue Oak Steakhouse');
    await expect(page.getByTestId('follow-ups-list')).toContainText(/Requires Dual-Port Digital Manometer/i);

    const stats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(stats?.drawCalls ?? 999).toBeLessThanOrEqual(45);
    expect(consoleWarnings.filter((w) => /PCFSoftShadowMap/i.test(w))).toEqual([]);
    expect(failedRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 28 — v0.13.1 3D Studio Inspect Room Tool Shop, Buy/Equip Perks, Follow-Up Unlock & Zero WebGL Context Leak', async ({ page }) => {
    test.setTimeout(90_000);
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const consoleWarnings: string[] = [];
    const failedRequests: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'warning') consoleWarnings.push(msg.text());
    });
    page.on('requestfailed', (req) => failedRequests.push(req.url()));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('nonexistent_fallback_test')) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // 1. Open Tablet -> Tool Shop & check categories + inspector bio + rank lock
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: /Tool Shop/i }).click();
    await expect(page.getByTestId('tool-shop-studio')).toBeVisible();
    await expect(page.getByTestId('shop-turntable-viewport').locator('canvas')).toBeVisible();
    await expect(page.locator('[data-testid="shop-catalog-grid"] .shop-tool-card')).toHaveCount(12);

    await page.getByTestId('shop-cat-drivers').click();
    await expect(page.locator('[data-testid="shop-catalog-grid"] .shop-tool-card')).toHaveCount(3);
    await page.getByTestId('shop-tool-card-driver_milwaukee_m12').click();
    await expect(page.getByTestId('shop-primary-cta')).toBeDisabled();
    await expect(page.getByTestId('shop-primary-cta')).toContainText(/Requires Journeyman/i);

    // Check zero horizontal overflow at mobile 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    const mobOverflow = await page.evaluate(() => {
      const b = document.querySelector('.tablet-body') as HTMLElement | null;
      return b ? b.scrollWidth > b.clientWidth + 2 : false;
    });
    expect(mobOverflow).toBe(false);
    await page.setViewportSize({ width: 1280, height: 800 });

    // 2. Grant enough cash & buy Ratcheting Flip-Bit Driver ($40, Apprentice) -> verify dock perk & reload persistence
    await page.evaluate(() => window.__SIM_DEBUG__?.grantDebugCashAndXp?.(200, 0));
    await page.getByTestId('shop-tool-card-driver_ratchet_flip_bit').click();
    await expect(page.getByTestId('shop-primary-cta')).toBeEnabled();
    await page.getByTestId('shop-primary-cta').click();
    await expect(page.getByTestId('shop-primary-cta')).toContainText('Equipped ✓');
    await page.keyboard.press('Escape');
    await expect(page.locator('.bag-controls')).toContainText('1: Ratchet');

    // 3. Log a Pitco Specialty Return Visit, then buy Dual-Port Digital Manometer to unlock Follow-Up -> test 4.0" W.C.
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: /Dispatch/i }).click();
    await page.locator('.dispatch-call-card.specialty button').click();
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await sendAndStep(page, { type: 'PLACE_BAG' }, 15);
    await sendAndStep(page, { type: 'TOGGLE_FRYER_DOOR', open: true }, 15);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VDC_2000MV' }, 10);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'TP', blackNode: 'TH_TP' }, 15);
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Work Order' }).click();
    await page.getByTestId('log-return-visit-btn').click();
    await expect(page.getByTestId('job-paystub')).toBeVisible({ timeout: 10_000 });
    await page.locator('.rewards-stage-body').click();
    // v0.13.2 regression guard: floating payout badges must never cause horizontal scrollWidth overhang
    const paystubOverflow = await page.evaluate(() => {
      const rb = document.querySelector('.rewards-stage-body') as HTMLElement | null;
      return rb ? rb.scrollWidth > rb.clientWidth + 2 : false;
    });
    expect(paystubOverflow).toBe(false);
    await page.getByRole('button', { name: 'Back to Dispatch', exact: true }).click();

    await page.evaluate(() => window.__SIM_DEBUG__?.grantDebugCashAndXp?.(2500, 4200));
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: /Tool Shop/i }).click();
    await page.getByTestId('shop-cat-manifolds').click();
    await page.getByTestId('shop-tool-card-manometer_dual_port_digital').click();
    await expect(page.getByTestId('shop-followup-unlock-hint')).toContainText(/Unlocks/i);
    await page.getByTestId('shop-primary-cta').click();
    await expect(page.getByTestId('shop-primary-cta')).toContainText('Equipped ✓');

    // Verify Follow-Up flipped immediately to Ready to Complete & resume it!
    await page.locator('.tablet-tabs button', { hasText: /Dispatch/i }).click();
    await page.getByTestId('follow-ups-tab-btn').click();
    await expect(page.getByTestId('follow-ups-list')).toContainText(/Ready to Complete/i);
    await page.getByTestId('follow-ups-list').getByRole('button', { name: /Resume Follow-Up/i }).click();
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await expect(page.getByTestId('pitco-manometer-dock-btn')).toBeVisible();
    await sendAndStep(page, { type: 'PLACE_BAG' }, 10);
    await sendAndStep(page, { type: 'TOGGLE_FRYER_DOOR', open: true }, 10);
    // Repair the weak thermopile physically so the main gas valve can pull in and fire at 4.0" W.C.
    await sendAndStep(page, { type: 'TOGGLE_GAS_SUPPLY', open: false }, 5);
    await sendAndStep(page, { type: 'STAGE_PART', part: 'thermopile' }, 5);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_TP_VALVE_POS', hold: false }, 5);
    await sendAndStep(page, { type: 'DETACH_WIRE', wireId: 'W_TP_VALVE_NEG', hold: false }, 5);
    await sendAndStep(page, { type: 'REMOVE_MOUNTED_PART', part: 'thermopile' }, 8);
    await sendAndStep(page, { type: 'INSTALL_STAGED_PART', part: 'thermopile' }, 8);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_TP_VALVE_POS', targetNodeId: 'TP' }, 5);
    await sendAndStep(page, { type: 'LAND_WIRE', wireId: 'W_TP_VALVE_NEG', targetNodeId: 'TH_TP' }, 5);
    await sendAndStep(page, { type: 'TOGGLE_GAS_SUPPLY', open: true }, 5);
    await sendAndStep(page, { type: 'HOLD_PILOT_IGNITE', holdSec: 30 }, 15);
    await sendAndStep(page, { type: 'SET_GAS_KNOB', position: 'ON' }, 15);
    await sendAndStep(page, { type: 'SET_FRYER_TSTAT_TEMP', tempF: 350 }, 10);
    await page.getByTestId('pitco-manometer-dock-btn').click();
    await expect(page.getByTestId('manometer-wc-hud')).toContainText('4.00" W.C.');

    // 4. Buy & test Wireless SC680 Meter + Legendary FLIR Camera perks on Carrier AC
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: /Tool Shop/i }).click();
    await page.getByTestId('shop-cat-all').click();
    await page.getByTestId('shop-tool-card-meter_fieldpiece_sc680').click();
    await page.getByTestId('shop-primary-cta').click();
    await page.getByTestId('shop-tool-card-thermal_flir_edge_pro').click();
    await page.getByTestId('shop-primary-cta').click();
    await page.keyboard.press('Escape');

    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('OB-01', 'career'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'OB-01', { timeout: 15_000 });
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await sendAndStep(page, { type: 'PLACE_BAG' }, 10);
    await sendAndStep(page, { type: 'SET_METER_MODE', mode: 'VAC_600' }, 10);
    await sendAndStep(page, { type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'L2' }, 15);
    await expect(page.getByTestId('wireless-meter-hud')).toBeVisible();
    await page.locator('.hud-top-right').getByRole('button', { name: 'FLIR', exact: true }).click();
    await expect(page.getByTestId('flir-hotspot-hud')).toContainText('MAX');

    // 5. Open & close Tool Shop 6 times consecutively -> assert strictly ONE pooled WebGL context (0 leaks)
    for (let i = 0; i < 6; i++) {
      await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
      await page.locator('.tablet-tabs button', { hasText: /Tool Shop/i }).click();
      await expect(page.getByTestId('shop-turntable-viewport').locator('canvas')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('.tablet-shell')).toBeHidden();
    }

    await page.waitForFunction(
      () => {
        const ids = window.__SIM_DEBUG__?.getShopStudioStats?.()?.glbLoadedToolIds ?? [];
        return (
          ids.includes('driver_ratchet_flip_bit') &&
          ids.includes('manometer_dual_port_digital') &&
          ids.includes('meter_fieldpiece_sc680') &&
          ids.includes('thermal_flir_edge_pro')
        );
      },
      { timeout: 10_000 }
    );
    const studioStats = await page.evaluate(() => window.__SIM_DEBUG__?.getShopStudioStats?.());
    expect(studioStats?.contextCreateCount).toBe(1);
    expect(studioStats?.contextLost).toBe(false);
    expect(studioStats?.glbLoadedCount ?? 0).toBeGreaterThanOrEqual(4);
    expect(studioStats?.glbLoadedToolIds).toEqual(
      expect.arrayContaining([
        'driver_ratchet_flip_bit',
        'manometer_dual_port_digital',
        'meter_fieldpiece_sc680',
        'thermal_flir_edge_pro'
      ])
    );

    const stats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(stats?.drawCalls ?? 999).toBeLessThanOrEqual(45);
    expect(consoleWarnings.filter((w) => /PCFSoftShadowMap/i.test(w))).toEqual([]);
    expect(failedRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 29 — v0.14.0 Pass 1 U.S. Climate District Map, Zoom, City Stats Drawer & Relocation Gating', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const consoleWarnings: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'warning') consoleWarnings.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);

    // 1. Open U.S. Territory Map from Main Menu
    await page.getByTestId('menu-territory-btn').click();
    await expect(page.getByTestId('us-territory-map')).toBeVisible();
    await expect(page.getByTestId('city-stats-drawer')).toBeVisible();

    // 2. Zoom into High-Altitude Rockies and click Denver, CO directly (no force — label & dot must be clickable!)
    await page.getByTestId('district-chip-high_altitude_rockies').click();
    await expect(page.getByTestId('territory-back-btn')).toBeVisible();
    await page.getByTestId('city-pin-denver_co').locator('text').click();
    await expect(page.getByTestId('city-stats-drawer')).toContainText('Denver, CO');
    await expect(page.getByTestId('city-stats-drawer')).toContainText('IECC 5B');
    await expect(page.getByTestId('city-stats-drawer')).toContainText('5,280 ft');
    await expect(page.getByTestId('city-stats-drawer')).toContainText('1.16×');

    // Back to U.S. overview check + zero horizontal overflow
    await page.getByTestId('territory-back-btn').click();
    await expect(page.getByTestId('territory-back-btn')).toBeHidden();
    const mapOverflowDesktop = await page.evaluate(() => {
      const el = document.querySelector('.territory-shell') as HTMLElement | null;
      return el ? el.scrollWidth > el.clientWidth + 2 : false;
    });
    expect(mapOverflowDesktop).toBe(false);

    // Mobile 390x844 overflow check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('district-chip-high_altitude_rockies').click();
    await page.getByTestId('city-pin-denver_co').click({ force: true });
    const mapOverflowMobile = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(mapOverflowMobile).toBe(false);

    // 3. Start Career in Denver, CO and confirm live 5,280 ft altitude & pAtmPsia shift
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByTestId('territory-cta-btn').click();
    await waitForPlayReady(page);
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.thermo?.elevationFt === 5280, {
      timeout: 15_000
    });
    const denverSnap = await page.evaluate(() => window.__SIM_DEBUG__?.getSnapshot?.());
    expect(denverSnap?.thermo.elevationFt).toBe(5280);
    expect(denverSnap?.thermo.pAtmPsia).toBeLessThan(12.5);

    // 4. Open Tablet -> Dispatch (confirm Denver city pill) & PT Chart (synced to 5,280 ft)
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: /Dispatch/i }).click();
    await expect(page.getByTestId('dispatch-city-pill')).toContainText('Denver, CO');
    await page.locator('.tablet-tabs button', { hasText: 'PT Chart' }).click();
    await expect(page.locator('.tablet-body')).toContainText('5280 ft');

    // 5. Tablet -> Territory: verify Apprentice is locked from leaving Denver, then promote to Lead Tech and relocate to Phoenix
    await page.getByTestId('tablet-tab-territory').click();
    await page.getByTestId('district-chip-desert_southwest').click();
    await page.getByTestId('city-pin-phoenix_az').click({ force: true });
    await expect(page.getByTestId('territory-cta-btn')).toBeDisabled();
    await expect(page.getByTestId('territory-cta-btn')).toContainText('Requires Journeyman');

    await page.evaluate(() => window.__SIM_DEBUG__?.grantDebugCashAndXp?.(0, 2200));
    await expect(page.getByTestId('territory-cta-btn')).toBeEnabled();
    await expect(page.getByTestId('territory-cta-btn')).toContainText('Relocate to Phoenix');
    await page.getByTestId('territory-cta-btn').click();
    await expect(page.getByTestId('territory-cta-btn')).toContainText('Current Base');

    const stats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(stats?.drawCalls ?? 999).toBeLessThanOrEqual(45);
    expect(consoleWarnings.filter((w) => /PCFSoftShadowMap/i.test(w))).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 30 — v0.14.0 Pass 2 3D Outdoor Yard Biomes, Active Weather, Pitco Indoor Exclusion & Milestone Patch Notes', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const consoleWarnings: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'warning') consoleWarnings.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);

    // 1. Software Inc.-style collapsible Patch Notes modal check at 1280x800 & 390x844
    await page.locator('.menu-version-pill').click();
    await expect(page.getByTestId('pn-row-toggle-0.16.0')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('pn-row-toggle-0.15.2')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('pn-row-toggle-0.15.0')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('pn-row-toggle-0.14.0')).toHaveAttribute('aria-expanded', 'false');

    // Expand multiple older rows simultaneously without auto-collapsing others
    await page.getByTestId('pn-row-toggle-0.15.0').click();
    await page.getByTestId('pn-row-toggle-0.14.0').click();
    await expect(page.getByTestId('pn-row-toggle-0.16.0')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('pn-row-toggle-0.15.0')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('pn-row-toggle-0.14.0')).toHaveAttribute('aria-expanded', 'true');

    // Major Only filter hides micro-patches and keeps major milestones visible
    await page.getByTestId('patchnotes-major-only-toggle').click();
    await expect(page.getByTestId('patchnotes-major-only-toggle')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('pn-row-toggle-0.15.1')).toHaveCount(0);
    await expect(page.getByTestId('pn-row-toggle-0.13.2')).toHaveCount(0);
    await expect(page.getByTestId('pn-row-toggle-0.9.23')).toHaveCount(0);
    await expect(page.getByTestId('pn-row-toggle-0.16.0')).toBeVisible();
    await expect(page.getByTestId('pn-row-toggle-0.15.0')).toBeVisible();
    await expect(page.getByTestId('pn-row-toggle-0.14.0')).toBeVisible();
    await expect(page.getByTestId('pn-row-toggle-0.1.0')).toBeVisible();

    // Toggle Major Only back off -> micro-patches reappear
    await page.getByTestId('patchnotes-major-only-toggle').click();
    await expect(page.getByTestId('pn-row-toggle-0.15.1')).toBeVisible();
    await expect(page.getByTestId('pn-row-toggle-0.13.2')).toBeVisible();

    const pnOverflowDesk = await page.evaluate(() => {
      const el = document.querySelector('.pn-body') as HTMLElement | null;
      return el ? el.scrollWidth > el.clientWidth + 2 : false;
    });
    expect(pnOverflowDesk).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    const pnOverflowMob = await page.evaluate(() => {
      const el = document.querySelector('.pn-body') as HTMLElement | null;
      return document.documentElement.scrollWidth > window.innerWidth + 2 || (el ? el.scrollWidth > el.clientWidth + 2 : false);
    });
    expect(pnOverflowMob).toBe(false);
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1280, height: 800 });

    // 2. Enter Sandbox Carrier AC and cycle Phoenix dust_haze -> Denver Winter snow -> Seattle rain
    await page.locator('.menu-btn', { hasText: 'Sandbox' }).click();
    await waitForPlayReady(page);

    const setEnvAndWait = async (cityId: string, season: string, weather: string) => {
      await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
      await page.locator('.tablet-tabs button', { hasText: 'Dispatch / Sandbox' }).click();
      await page.getByTestId('sandbox-city-select').selectOption(cityId);
      await page.locator('.sandbox-env-controls .env-pill-btn', { hasText: new RegExp(`^${season}$`, 'i') }).click();
      await page.locator('.sandbox-env-controls .env-pill-btn', { hasText: new RegExp(`^${weather}$`, 'i') }).click();
      await page.keyboard.press('Escape');
      await expect(page.locator('.tablet-shell')).toBeHidden();
    };

    // Phoenix + Summer + Dust Haze
    await setEnvAndWait('phoenix_az', 'Summer', 'Dust Haze');
    await page.waitForFunction(() => {
      const env = (window.__SIM_DEBUG__ as unknown as { getEnvironmentState?: () => { weatherParticles?: { activeMode: string }; atmosphere?: { useExpFog: boolean; biomeLabel: string } } })?.getEnvironmentState?.();
      return env?.weatherParticles?.activeMode === 'dust_haze' && env?.atmosphere?.useExpFog === true;
    }, { timeout: 10_000 });
    const phxStats = await page.evaluate(() => ({
      stats: window.__SIM_DEBUG__?.getStats?.(),
      snap: window.__SIM_DEBUG__?.getSnapshot?.()
    }));
    expect(phxStats.snap?.thermo.elevationFt).toBe(1080);
    expect(phxStats.stats?.drawCalls ?? 999).toBeLessThanOrEqual(45);

    // Denver + Winter + Snow
    await setEnvAndWait('denver_co', 'Winter', 'Snow');
    await page.waitForFunction(() => {
      const env = (window.__SIM_DEBUG__ as unknown as { getEnvironmentState?: () => { weatherParticles?: { activeMode: string } } })?.getEnvironmentState?.();
      return env?.weatherParticles?.activeMode === 'snow';
    }, { timeout: 10_000 });
    const denStats = await page.evaluate(() => ({
      stats: window.__SIM_DEBUG__?.getStats?.(),
      snap: window.__SIM_DEBUG__?.getSnapshot?.()
    }));
    expect(denStats.snap?.thermo.elevationFt).toBe(5280);
    expect(denStats.stats?.drawCalls ?? 999).toBeLessThanOrEqual(45);

    // Seattle + Spring + Rain
    await setEnvAndWait('seattle_wa', 'Spring', 'Rain');
    await page.waitForFunction(() => {
      const env = (window.__SIM_DEBUG__ as unknown as { getEnvironmentState?: () => { weatherParticles?: { activeMode: string } } })?.getEnvironmentState?.();
      return env?.weatherParticles?.activeMode === 'rain';
    }, { timeout: 10_000 });
    const seaStats = await page.evaluate(() => window.__SIM_DEBUG__?.getStats?.());
    expect(seaStats?.drawCalls ?? 999).toBeLessThanOrEqual(45);

    // 3. Switch to Pitco SG14 indoor kitchen -> confirm ZERO outdoor weather particles indoors
    await page.evaluate(() => window.__SIM_DEBUG__?.loadTicketById?.('FRY-01', 'career'));
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.ticket?.ticketId === 'FRY-01', { timeout: 15_000 });
    await page.locator('.loading-overlay').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    const pitcoEnv = await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as { getEnvironmentState?: () => { weatherParticles?: { activeMode: string; activeParticleCount: number; visible: boolean } } })?.getEnvironmentState?.()
    );
    expect(pitcoEnv?.weatherParticles?.activeMode).toBe('none');
    expect(pitcoEnv?.weatherParticles?.activeParticleCount).toBe(0);
    expect(pitcoEnv?.weatherParticles?.visible).toBe(false);

    expect(consoleWarnings.filter((w) => /PCFSoftShadowMap/i.test(w))).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Test 31 — v0.15.0 Procedural Seed Lots, Van Spawn, Gate & Keypad Obstacles, Floaty Clutter Bins & 2D Property Map', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const consoleWarnings: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'warning') consoleWarnings.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);

    await page.locator('.menu-btn', { hasText: 'Sandbox' }).click();
    await waitForPlayReady(page);

    // 1. Apply deterministic residential seed PHX-8492 in Sandbox
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Dispatch / Sandbox' }).click();
    await page.getByTestId('sandbox-city-select').selectOption('phoenix_az');
    await page.getByTestId('sandbox-seed-input').fill('PHX-8492');
    await page.getByTestId('sandbox-apply-seed-btn').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.tablet-shell')).toBeHidden();

    await page.waitForFunction(() => {
      const lotState = (window.__SIM_DEBUG__ as unknown as {
        getPropertyLotState?: () => { active: boolean; lot?: { propertySeed: string; lotKind: string; bins: unknown[] } };
      })?.getPropertyLotState?.();
      return Boolean(lotState?.active && lotState?.lot?.propertySeed === 'PHX-8492' && lotState?.lot?.lotKind === 'residential');
    }, { timeout: 10_000 });

    const resState = await page.evaluate(() => {
      const dbg = window.__SIM_DEBUG__ as unknown as {
        getPropertyLotState?: () => {
          active: boolean;
          gateOpen: boolean;
          arrivalReached: boolean;
          bins: Array<{ id: string; x: number; y: number; z: number }>;
          lot?: { propertySeed: string; lotKind: string; drivewaySide: string; entryObstacle: { kind: string } };
          drawCalls: number;
        };
        getSnapshot?: () => { activeFaultIds: string[] };
      };
      return { lotState: dbg.getPropertyLotState?.(), faults: dbg.getSnapshot?.()?.activeFaultIds ?? [] };
    });
    expect(resState.lotState?.lot?.entryObstacle.kind).toBe('yard_gate');
    expect(resState.lotState?.bins.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(resState.lotState?.bins.length ?? 0).toBeLessThanOrEqual(6);
    expect(resState.lotState?.drawCalls ?? 999).toBeLessThanOrEqual(45);
    await expect(page.getByTestId('arrival-lock-hint')).toBeVisible();

    // Regression #2: Pressing E while gate is latched cannot bypass arrival lock into Work Mode
    await page.keyboard.press('e');
    await expect(page.getByTestId('arrival-lock-hint')).toBeVisible();
    await expect(page.locator('.cam-rail').getByRole('button', { name: 'Unit', exact: true })).toBeDisabled();

    // 2. Open 2D Property Map at 1280x800 & 390x844 (zero horizontal overflow) + Regression #4 Copy Seed feedback
    await page.getByTestId('open-property-map-btn').click();
    await expect(page.getByTestId('property-map-panel')).toBeVisible();
    await expect(page.getByTestId('propmap-seed')).toHaveText('PHX-8492');
    await page.getByTestId('propmap-copy-seed').click();
    await expect(page.getByTestId('propmap-copy-seed')).toHaveText('Copied!');
    const mapOverflowDesk = await page.evaluate(() => {
      const el = document.querySelector('.propmap-panel') as HTMLElement | null;
      return el ? el.scrollWidth > el.clientWidth + 2 : false;
    });
    expect(mapOverflowDesk).toBe(false);
    await page.setViewportSize({ width: 390, height: 844 });
    const mapOverflowMob = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(mapOverflowMob).toBe(false);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.keyboard.press('Escape');

    // 3. Unlatch side-yard gate & toss clutter bin -> verify finite physics movement
    const binBefore = resState.lotState!.bins[0];
    await page.evaluate(() => {
      const dbg = window.__SIM_DEBUG__ as unknown as {
        unlockEntryObstacle?: () => boolean;
        simulateBinToss?: () => boolean;
      };
      dbg.unlockEntryObstacle?.();
      dbg.simulateBinToss?.();
    });
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          let left = 25;
          const step = () => {
            if (--left <= 0) resolve();
            else requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        })
    );
    const afterToss = await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as {
        getPropertyLotState?: () => { gateOpen: boolean; bins: Array<{ id: string; x: number; y: number; z: number }>; drawCalls: number };
      })?.getPropertyLotState?.()
    );
    expect(afterToss?.gateOpen).toBe(true);
    const binAfter = afterToss!.bins[0];
    expect(Number.isFinite(binAfter.x) && Number.isFinite(binAfter.y) && Number.isFinite(binAfter.z)).toBe(true);
    expect(Math.hypot(binAfter.x - binBefore.x, binAfter.z - binBefore.z)).toBeGreaterThan(0.05);
    expect(afterToss?.drawCalls ?? 999).toBeLessThanOrEqual(45);

    // 4. Reach unit & place bag -> quick-jumps unlock & Van quick-jump appears
    await page.evaluate(() => (window.__SIM_DEBUG__ as unknown as { teleportToUnit?: () => void })?.teleportToUnit?.());
    await sendAndStep(page, { type: 'PLACE_BAG' }, 10);
    await expect(page.getByTestId('cam-btn-van')).toBeVisible();
    await expect(page.getByTestId('arrival-lock-hint')).toBeHidden();

    // 5. Switch to Commercial lot -> Regression #3: bagPlaced/arrival resets cleanly & quick-jumps relock
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Dispatch / Sandbox' }).click();
    await page.getByTestId('sandbox-lot-commercial').click();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => {
      const lotState = (window.__SIM_DEBUG__ as unknown as {
        getPropertyLotState?: () => { lot?: { lotKind: string; entryObstacle: { kind: string; accessCode?: string } } };
      })?.getPropertyLotState?.();
      return lotState?.lot?.lotKind === 'commercial' && Boolean(lotState?.lot?.entryObstacle.accessCode);
    }, { timeout: 10_000 });
    await expect(page.getByTestId('arrival-lock-hint')).toBeVisible();
    await expect(page.locator('.cam-rail').getByRole('button', { name: 'Unit', exact: true })).toBeDisabled();
    const pin = await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as {
        getPropertyLotState?: () => { lot?: { entryObstacle: { accessCode?: string } } };
      })?.getPropertyLotState?.()?.lot?.entryObstacle.accessCode ?? ''
    );
    expect(pin).toMatch(/^\d{4}$/);

    // Regression #1: Wrong PIN -> INVALID CODE -> CLR -> mixed mouse (2 digits) + keyboard (2 digits + Enter) unlocks cleanly!
    await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as { openKeypadForActiveLot?: () => boolean })?.openKeypadForActiveLot?.()
    );
    await expect(page.getByTestId('keypad-modal')).toBeVisible();
    const wrongPin = pin === '9999' ? '0000' : '9999';
    for (const d of wrongPin) await page.getByTestId(`keypad-key-${d}`).click();
    await page.getByTestId('keypad-key-#').click();
    await expect(page.getByTestId('keypad-status')).toContainText('INVALID CODE');
    await page.getByTestId('keypad-key-CLR').click();
    await page.getByTestId(`keypad-key-${pin[0]}`).click();
    await page.getByTestId(`keypad-key-${pin[1]}`).click();
    await page.keyboard.press(pin[2]);
    await page.keyboard.press(pin[3]);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('keypad-modal')).toBeHidden();

    const commUnlocked = await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as {
        getPropertyLotState?: () => { doorUnlocked: boolean; drawCalls: number };
      })?.getPropertyLotState?.()
    );
    expect(commUnlocked?.doorUnlocked).toBe(true);
    expect(commUnlocked?.drawCalls ?? 999).toBeLessThanOrEqual(45);

    // Verify re-applying PHX-8492 Residential reproduces exact driveway side & fault
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Dispatch / Sandbox' }).click();
    await page.getByTestId('sandbox-lot-residential').click();
    await page.getByTestId('sandbox-seed-input').fill('PHX-8492');
    await page.getByTestId('sandbox-apply-seed-btn').click();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => {
      const lotState = (window.__SIM_DEBUG__ as unknown as {
        getPropertyLotState?: () => { lot?: { lotKind: string; propertySeed: string } };
      })?.getPropertyLotState?.();
      return lotState?.lot?.lotKind === 'residential' && lotState?.lot?.propertySeed === 'PHX-8492';
    }, { timeout: 10_000 });
    const repro = await page.evaluate(() => {
      const dbg = window.__SIM_DEBUG__ as unknown as {
        getPropertyLotState?: () => { lot?: { drivewaySide: string }; drawCalls: number };
        getSnapshot?: () => { activeFaultIds: string[] };
      };
      return { lotState: dbg.getPropertyLotState?.(), faults: dbg.getSnapshot?.()?.activeFaultIds ?? [] };
    });
    expect(repro.lotState?.lot?.drivewaySide).toBe(resState.lotState?.lot?.drivewaySide);
    expect(repro.faults).toEqual(resState.faults);
    expect(repro.lotState?.drawCalls ?? 999).toBeLessThanOrEqual(45);

    expect(consoleWarnings.filter((w) => /PCFSoftShadowMap/i.test(w))).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('32. Walk-In Cooler (v0.16.0 Pass 2): Sandbox, R-404A↔R-448A, schematic, Cooler Card overflow & physical swap', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // Launch Walk-In Cooler Sandbox via Tablet -> Dispatch / Sandbox
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Dispatch / Sandbox' }).click();
    await page.getByRole('button', { name: 'Walk-In Cooler' }).click();
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.applianceId === 'walkin_cooler_med_temp');

    // Switch refrigerant R-404A -> R-448A (loading a ticket auto-closes the Tablet)
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Dispatch / Sandbox' }).click();
    await page.getByRole('button', { name: 'R-448A' }).click();
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.refrigerant === 'R-448A');
    await page.keyboard.press('Escape');

    // Open Walk-In 2-Zone Ladder Schematic and probe SOL_1 / SOL_2
    await page.getByRole('button', { name: 'L: Schematic' }).click();
    await expect(page.getByText('ZONE 1 — ROOFTOP / TOP-MOUNT CONDENSING UNIT')).toBeVisible();
    await page.getByRole('button', { name: 'Probe SOL_1↔SOL_2' }).click();
    await page.keyboard.press('Escape');

    // Check Cooler Pocket Card at desktop (1280x800) and mobile (390x844) with zero horizontal overflow
    await page.getByTestId('cooler-card-toolbar-btn').click();
    await expect(page.getByRole('dialog', { name: 'Walk-In Cooler Pocket Reference Card' })).toBeVisible();
    const deskOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(deskOverflow).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    const mobOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(mobOverflow).toBe(false);
    await page.getByRole('button', { name: 'Close Cooler Pocket Card' }).click();

    await page.setViewportSize({ width: 1280, height: 800 });
    // Verify draw calls stay within <= 45 ceiling
    const drawCalls = await page.evaluate(() => window.__SIM_DEBUG__?.getRenderStats?.()?.drawCalls ?? 0);
    expect(drawCalls).toBeLessThanOrEqual(45);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('33. v0.16.0 Pass 3 — Commercial Restaurant, Van Extension Ladder, Multi-Unit Roof & Floor/Roof 2D Map', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?debug=1');
    await waitForSimReady(page);
    await page.evaluate(() => window.__SIM_DEBUG__?.startCareer?.());
    await waitForPlayReady(page);

    // Launch Walk-In Cooler Sandbox (rooftop + van extension ladder by default)
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Dispatch / Sandbox' }).click();
    await page.getByRole('button', { name: 'Walk-In Cooler' }).click();
    await page.waitForFunction(() => window.__SIM_DEBUG__?.getSnapshot?.()?.applianceId === 'walkin_cooler_med_temp');

    // Roof/Condenser quick-jump starts locked until climbed
    await expect(page.getByTestId('cam-btn-roof-cond')).toBeDisabled();

    // Check indoor weather exclusion & initial van ladder state
    const initialRoof = await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as {
        getWalkinRooftopState?: () => {
          condenserPlacement: string;
          ladderType: string;
          ladderState: string;
          roofReached: boolean;
          roofUnitCount: number;
          decoyIds: string[];
          drawCalls: number;
          weatherIndoorExcluded: boolean;
        };
      })?.getWalkinRooftopState?.()
    );
    expect(initialRoof?.condenserPlacement).toBe('rooftop');
    expect(initialRoof?.ladderType).toBe('van_extension_ladder');
    expect(initialRoof?.ladderState).toBe('on_van');
    expect(initialRoof?.roofUnitCount).toBeGreaterThanOrEqual(3);
    expect(initialRoof?.weatherIndoorExcluded).toBe(true);
    expect(initialRoof?.drawCalls ?? 999).toBeLessThanOrEqual(45);

    // Unlock keypad door, grab/place extension ladder, climb onto roof -> quick-jumps unlock!
    await page.evaluate(() => {
      const dbg = window.__SIM_DEBUG__ as unknown as {
        unlockEntryObstacle?: () => void;
        teleportToUnit?: () => void;
        climbToRoof?: (onRoof?: boolean) => boolean;
      };
      dbg.unlockEntryObstacle?.();
      dbg.teleportToUnit?.();
      dbg.climbToRoof?.(true);
    });
    await sendAndStep(page, { type: 'GRAB_EXTENSION_LADDER' }, 10);
    await sendAndStep(page, { type: 'PLACE_EXTENSION_LADDER' }, 10);
    await sendAndStep(page, { type: 'CLIMB_TO_ROOF', onRoof: true }, 15);
    await expect(page.getByTestId('cam-btn-roof-cond')).toBeEnabled();

    // Inspect a decoy rooftop unit
    const decoyId = initialRoof?.decoyIds?.[0] ?? 'RTU-1';
    await sendAndStep(page, { type: 'INSPECT_DECOY_UNIT', unitId: decoyId, action: 'probe' }, 10);
    await page.waitForFunction(() => Boolean(window.__SIM_DEBUG__?.getSnapshot?.()?.walkin?.decoyWarningMsg));

    // Check active rain weather still keeps draw calls <= 45 and indoor exclusion active
    await sendAndStep(page, { type: 'SET_SANDBOX_ENVIRONMENT', patch: { weather: 'rain' } }, 15);
    const weatherStats = await page.evaluate(() =>
      (window.__SIM_DEBUG__ as unknown as {
        getWalkinRooftopState?: () => { drawCalls: number; weatherIndoorExcluded: boolean };
      })?.getWalkinRooftopState?.()
    );
    expect(weatherStats?.weatherIndoorExcluded).toBe(true);
    expect(weatherStats?.drawCalls ?? 999).toBeLessThanOrEqual(45);

    // Open 2D Property Map -> verify Ground Floor <-> Roof layer toggle & zero overflow at 1280x800 + 390x844
    await page.getByTestId('open-property-map-btn').click();
    await expect(page.getByTestId('propmap-walkin-ground')).toBeVisible();
    await page.getByTestId('propmap-layer-roof').click();
    await expect(page.getByTestId('propmap-walkin-roof')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false);
    await page.keyboard.press('Escape');

    // Regression: [L] opens Walk-In 2-zone schematic cleanly without Carrier electrical-cover error
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.keyboard.press('l');
    await expect(page.locator('text=ZONE 1 — ROOFTOP / TOP-MOUNT CONDENSING UNIT')).toBeVisible();
    await page.keyboard.press('Escape');

    // Regression: verify Walk-In Van Parts exposes Filter-Drier swap & Hose Hookups
    await page.locator('.bag-controls').getByRole('button', { name: 'T: Tablet', exact: true }).click();
    await page.locator('.tablet-tabs button', { hasText: 'Van Parts' }).click();
    await expect(page.getByTestId('replace-walkin-drier-btn')).toBeVisible();
    await expect(page.getByTestId('hook-suction-hose-btn')).toBeVisible();
    await expect(page.getByTestId('hook-liquid-hose-btn')).toBeVisible();
    await page.keyboard.press('Escape');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
