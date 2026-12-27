import * as THREE from 'three';

/**
 * Generates crisp procedural CanvasTexture decals for the Carrier 24SCA536 Split AC,
 * Eaton C25 contactor, dual-run capacitor, 60A disconnect, and safety labels.
 * Reused across shared materials to stay well under mobile VRAM & draw-call budgets.
 */
export interface DecalTextureSet {
  nameplate: THREE.CanvasTexture;
  frontCabinetDecal: THREE.CanvasTexture;
  wiringDiagram: THREE.CanvasTexture;
  nfpaLabel: THREE.CanvasTexture;
  ghsA2lLabel: THREE.CanvasTexture;
  capTopLabel: THREE.CanvasTexture;
  capSideLabel: THREE.CanvasTexture;
  contactorLegend: THREE.CanvasTexture;
  disconnectLabel: THREE.CanvasTexture;
  disconnectHandleLabel: THREE.CanvasTexture;
  concretePad: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTex(c: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createDecalTextures(refrigerant: 'R-454B' | 'R-410A' = 'R-454B'): DecalTextureSet {
  // 1. Carrier OEM Nameplate
  const [npC, np] = makeCanvas(512, 320);
  np.fillStyle = '#d4d8dd';
  np.fillRect(0, 0, 512, 320);
  np.strokeStyle = '#1e293b';
  np.lineWidth = 8;
  np.strokeRect(8, 8, 496, 304);
  np.fillStyle = '#0f3d7a';
  np.fillRect(16, 16, 480, 52);
  np.fillStyle = '#ffffff';
  np.font = 'bold 30px sans-serif';
  np.fillText('Carrier  COMFORT SERIES', 32, 52);
  np.fillStyle = '#0f172a';
  np.font = 'bold 20px monospace';
  const model = refrigerant === 'R-454B' ? '24SCA536W003' : '24SCA436W003';
  const charge = refrigerant === 'R-454B' ? '104 oz (6.5 lb)' : '109 oz (6.8 lb)';
  const lines = [
    `MODEL: ${model}     S/N: 3826E14892`,
    `VOLTS: 208/230V   1-PH   60 Hz`,
    `COMP RLA: 14.6 A   LRA: 79.0 A`,
    `OFM  FLA:  1.2 A   HP:  1/5`,
    `MCA: 19.5 A   MAX FUSE/MOP: 30 A`,
    `REFRIGERANT: ${refrigerant} (${refrigerant === 'R-454B' ? 'A2L' : 'A1'})`,
    `FACTORY CHARGE: ${charge}`,
    `DESIGN PSI: HIGH 650 / LOW 300`
  ];
  lines.forEach((l, idx) => np.fillText(l, 28, 102 + idx * 26));
  const nameplate = finalizeTex(npC);

  // 2. Internal OEM Wiring Diagram Sticker (768×960 high-res vinyl decal — matches LadderSchematic.tsx 1-to-1!)
  const [wdC, wd] = makeCanvas(768, 960);
  wd.fillStyle = '#f6f7f2';
  wd.fillRect(0, 0, 768, 960);
  wd.strokeStyle = '#0f172a';
  wd.lineWidth = 10;
  wd.strokeRect(14, 14, 740, 932);
  // Navy OEM Title Banner
  wd.fillStyle = '#0f3d7a';
  wd.fillRect(24, 24, 720, 74);
  wd.fillStyle = '#ffffff';
  wd.font = 'bold 28px sans-serif';
  wd.textAlign = 'center';
  wd.fillText('CARRIER 24SCA536 — WIRING DIAGRAM', 384, 58);
  wd.font = 'bold 16px monospace';
  wd.fillStyle = '#dbeafe';
  wd.fillText('ANSI / NEMA LADDER  •  208/230V 1-PH 60Hz  •  CLASS 2 24VAC', 384, 84);

  const lineInk = '#0f172a';
  const redInk = '#b91c1c';
  const shuntInk = '#c2410c';
  const ctrlInk = '#0369a1';
  wd.textAlign = 'center';

  // Section 1: Line Voltage Rails (L1 left, L2 right)
  wd.strokeStyle = redInk;
  wd.lineWidth = 5;
  wd.beginPath();
  wd.moveTo(76, 134); wd.lineTo(76, 488);
  wd.moveTo(692, 134); wd.lineTo(692, 488);
  wd.stroke();
  wd.fillStyle = redInk;
  wd.font = 'bold 24px monospace';
  wd.fillText('L1', 76, 126);
  wd.fillText('L2', 692, 126);

  // Rung 100: 2-Pole 60A Disconnect + 1P+Shunt CC1 Contactor
  wd.fillStyle = '#64748b';
  wd.font = 'bold 16px monospace';
  wd.fillText('100', 44, 178);
  wd.strokeStyle = lineInk;
  wd.lineWidth = 4;
  wd.beginPath();
  wd.moveTo(76, 172); wd.lineTo(138, 172);
  wd.moveTo(692, 172); wd.lineTo(630, 172);
  // Disconnect blades (angled slightly open graphic + gang tie)
  wd.moveTo(138, 172); wd.lineTo(182, 150);
  wd.moveTo(586, 172); wd.lineTo(630, 150);
  wd.moveTo(182, 172); wd.lineTo(256, 172);
  wd.moveTo(586, 172); wd.lineTo(526, 172);
  wd.stroke();
  // Dashed gang bar
  wd.save();
  wd.setLineDash([7, 7]);
  wd.strokeStyle = '#64748b';
  wd.lineWidth = 2;
  wd.beginPath();
  wd.moveTo(160, 161); wd.lineTo(608, 161);
  wd.stroke();
  wd.restore();
  wd.fillStyle = '#0f172a';
  wd.font = 'bold 17px monospace';
  wd.fillText('DISC 60A (2-POLE)', 384, 144);
  wd.fillStyle = '#475569';
  wd.font = 'bold 14px monospace';
  wd.fillText('BK', 106, 163);
  wd.fillStyle = redInk;
  wd.fillText('RD', 661, 163);

  // CC1 NO Contact (L1-T1)
  wd.strokeStyle = lineInk;
  wd.lineWidth = 4;
  wd.beginPath();
  wd.moveTo(256, 154); wd.lineTo(256, 190);
  wd.moveTo(286, 154); wd.lineTo(286, 190);
  wd.stroke();
  wd.fillStyle = '#0f172a';
  wd.font = 'bold 15px monospace';
  wd.fillText('CC1 NO', 271, 146);

  // CC1 Solid Shunt Jumper (L2-T2)
  wd.fillStyle = '#fff7ed';
  wd.fillRect(466, 159, 60, 26);
  wd.strokeStyle = shuntInk;
  wd.lineWidth = 3;
  wd.strokeRect(466, 159, 60, 26);
  wd.fillStyle = shuntInk;
  wd.font = 'bold 14px monospace';
  wd.fillText('SHUNT', 496, 177);

  // Vertical T1 & T2 Buses
  wd.strokeStyle = lineInk;
  wd.lineWidth = 4;
  wd.beginPath();
  wd.moveTo(286, 172); wd.lineTo(286, 404);
  wd.stroke();
  wd.strokeStyle = shuntInk;
  wd.beginPath();
  wd.moveTo(466, 172); wd.lineTo(466, 404);
  wd.stroke();
  wd.fillStyle = '#0f172a';
  wd.font = 'bold 15px monospace';
  wd.fillText('T1', 268, 224);
  wd.fillStyle = shuntInk;
  wd.fillText('T2', 485, 224);

  // Rung 101: Copeland Scroll COMP (C/R/S + OL)
  wd.fillStyle = '#64748b';
  wd.font = 'bold 16px monospace';
  wd.fillText('101', 44, 294);
  wd.strokeStyle = lineInk;
  wd.lineWidth = 4;
  wd.beginPath();
  wd.moveTo(286, 288); wd.lineTo(334, 288);
  wd.stroke();
  wd.fillStyle = '#e2e8f0';
  wd.beginPath();
  wd.arc(372, 288, 38, 0, Math.PI * 2);
  wd.fill();
  wd.stroke();
  wd.fillStyle = '#0f172a';
  wd.font = 'bold 17px monospace';
  wd.fillText('COMP', 372, 284);
  wd.font = 'bold 13px monospace';
  wd.fillStyle = shuntInk;
  wd.fillText('OL', 372, 304);
  wd.fillStyle = '#0f172a';
  wd.fillText('C', 344, 293);
  wd.fillText('R', 399, 276);
  wd.fillText('S', 399, 309);
  // COMP R -> T2 (RD)
  wd.strokeStyle = redInk;
  wd.beginPath(); wd.moveTo(410, 272); wd.lineTo(466, 272); wd.stroke();
  wd.fillStyle = redInk; wd.font = 'bold 13px monospace'; wd.fillText('RD', 438, 265);
  // COMP S -> HERM Cap (YL)
  wd.strokeStyle = '#a16207';
  wd.beginPath(); wd.moveTo(410, 304); wd.lineTo(524, 304); wd.lineTo(524, 288); wd.lineTo(548, 288); wd.stroke();
  wd.fillStyle = '#a16207'; wd.fillText('YL', 494, 298);

  // Rung 102: Outdoor Fan Motor OFM (C/R/S)
  wd.fillStyle = '#64748b';
  wd.font = 'bold 16px monospace';
  wd.fillText('102', 44, 410);
  wd.strokeStyle = '#1d4ed8';
  wd.lineWidth = 4;
  wd.beginPath(); wd.moveTo(286, 404); wd.lineTo(338, 404); wd.stroke();
  wd.fillStyle = '#1d4ed8'; wd.font = 'bold 13px monospace'; wd.fillText('BL', 310, 396);
  wd.strokeStyle = lineInk;
  wd.fillStyle = '#e2e8f0';
  wd.beginPath(); wd.arc(372, 404, 34, 0, Math.PI * 2); wd.fill(); wd.stroke();
  wd.fillStyle = '#0f172a'; wd.font = 'bold 16px monospace'; wd.fillText('OFM', 372, 402);
  wd.font = 'bold 12px monospace'; wd.fillText('1/5 HP', 372, 420);
  wd.fillText('C', 347, 409); wd.fillText('R', 396, 393); wd.fillText('S', 396, 422);
  // OFM R -> T2 (BK)
  wd.strokeStyle = lineInk;
  wd.beginPath(); wd.moveTo(406, 388); wd.lineTo(466, 388); wd.stroke();
  wd.fillText('BK', 438, 382);
  // OFM S -> FAN Cap (PR)
  wd.strokeStyle = '#6b21a8';
  wd.beginPath(); wd.moveTo(406, 418); wd.lineTo(524, 418); wd.lineTo(524, 404); wd.lineTo(548, 404); wd.stroke();
  wd.fillStyle = '#6b21a8'; wd.fillText('PR', 494, 412);

  // Dashed DUAL-RUN CAPACITOR BOX (45/5 uF 440V)
  wd.save();
  wd.setLineDash([7, 5]);
  wd.strokeStyle = ctrlInk;
  wd.lineWidth = 3;
  wd.strokeRect(538, 240, 128, 206);
  wd.restore();
  wd.fillStyle = ctrlInk;
  wd.font = 'bold 14px monospace';
  wd.fillText('CAP 45/5 uF', 602, 260);
  // HERM 45 uF symbol
  wd.strokeStyle = ctrlInk;
  wd.lineWidth = 4;
  wd.beginPath();
  wd.moveTo(548, 288); wd.lineTo(580, 288);
  wd.moveTo(580, 272); wd.lineTo(580, 304);
  wd.moveTo(596, 272); wd.lineTo(596, 304);
  wd.moveTo(596, 288); wd.lineTo(632, 288);
  wd.stroke();
  wd.fillText('HERM 45uF', 598, 326);
  // FAN 5 uF symbol
  wd.beginPath();
  wd.moveTo(548, 404); wd.lineTo(580, 404);
  wd.moveTo(580, 388); wd.lineTo(580, 420);
  wd.moveTo(596, 388); wd.lineTo(596, 420);
  wd.moveTo(596, 404); wd.lineTo(632, 404);
  wd.stroke();
  wd.fillText('FAN 5uF', 598, 438);
  // Common CAP C bus back to T2
  wd.strokeStyle = shuntInk;
  wd.lineWidth = 3.5;
  wd.beginPath();
  wd.moveTo(632, 288); wd.lineTo(632, 404);
  wd.moveTo(632, 346); wd.lineTo(656, 346); wd.lineTo(656, 224); wd.lineTo(466, 224);
  wd.stroke();
  wd.fillStyle = shuntInk;
  wd.font = 'bold 14px monospace';
  wd.fillText('CAP C', 632, 362);

  // Transformer T1 Divider (240V / 24V 40VA)
  wd.save();
  wd.setLineDash([8, 6]);
  wd.strokeStyle = '#64748b';
  wd.lineWidth = 2;
  wd.beginPath(); wd.moveTo(36, 514); wd.lineTo(732, 514); wd.stroke();
  wd.restore();
  wd.fillStyle = '#f6f7f2';
  wd.fillRect(268, 488, 232, 54);
  wd.strokeStyle = '#0f172a';
  wd.lineWidth = 3;
  wd.strokeRect(268, 488, 232, 54);
  wd.strokeStyle = redInk;
  wd.lineWidth = 3;
  wd.beginPath();
  for (let i = 0; i < 3; i++) {
    const x0 = 288 + i * 24;
    wd.moveTo(x0, 504); wd.quadraticCurveTo(x0 + 12, 492, x0 + 24, 504);
  }
  wd.stroke();
  wd.strokeStyle = '#334155';
  wd.beginPath();
  wd.moveTo(288, 511); wd.lineTo(360, 511);
  wd.moveTo(288, 517); wd.lineTo(360, 517);
  wd.stroke();
  wd.strokeStyle = ctrlInk;
  wd.beginPath();
  for (let i = 0; i < 3; i++) {
    const x0 = 288 + i * 24;
    wd.moveTo(x0, 524); wd.quadraticCurveTo(x0 + 12, 536, x0 + 24, 524);
  }
  wd.stroke();
  wd.fillStyle = '#0f172a';
  wd.font = 'bold 16px monospace';
  wd.fillText('T1 40VA', 432, 512);
  wd.fillStyle = ctrlInk;
  wd.font = 'bold 13px monospace';
  wd.fillText('240 / 24 VAC', 432, 532);

  // Section 2: 24 VAC Class 2 Control Circuit
  wd.fillStyle = ctrlInk;
  wd.font = 'bold 20px sans-serif';
  wd.fillText('24 VAC CLASS 2 CONTROL CIRCUIT (3A FUSE)', 384, 578);
  wd.strokeStyle = ctrlInk;
  wd.lineWidth = 5;
  wd.beginPath();
  wd.moveTo(76, 600); wd.lineTo(76, 748);
  wd.moveTo(692, 600); wd.lineTo(692, 748);
  wd.stroke();
  wd.font = 'bold 22px monospace';
  wd.fillText('R', 76, 592);
  wd.fillText('C', 692, 592);

  // Rung 103: FU1 3A -> TSTAT Y -> HPS -> LPS -> CC1 Coil -> C
  wd.fillStyle = '#64748b';
  wd.font = 'bold 16px monospace';
  wd.fillText('103', 44, 680);
  wd.strokeStyle = ctrlInk;
  wd.lineWidth = 4;
  wd.beginPath(); wd.moveTo(76, 674); wd.lineTo(132, 674); wd.stroke();
  // FU1 3A S-wave Fuse
  wd.fillStyle = '#f3e8ff';
  wd.strokeStyle = '#6b21a8';
  wd.lineWidth = 3;
  wd.fillRect(132, 654, 70, 40);
  wd.strokeRect(132, 654, 70, 40);
  wd.beginPath();
  wd.moveTo(142, 674);
  wd.quadraticCurveTo(155, 658, 167, 674);
  wd.quadraticCurveTo(180, 690, 192, 674);
  wd.stroke();
  wd.fillStyle = '#6b21a8'; wd.font = 'bold 15px monospace'; wd.fillText('FU1 3A', 167, 646);

  // TSTAT Y
  wd.strokeStyle = ctrlInk; wd.lineWidth = 4;
  wd.beginPath(); wd.moveTo(202, 674); wd.lineTo(256, 674); wd.stroke();
  wd.strokeStyle = lineInk;
  wd.beginPath(); wd.moveTo(256, 674); wd.lineTo(304, 652); wd.stroke();
  wd.fillStyle = '#0f172a'; wd.fillText('TSTAT Y', 280, 642);

  // HPS 610 PSI
  wd.strokeStyle = ctrlInk;
  wd.beginPath(); wd.moveTo(304, 674); wd.lineTo(356, 674); wd.stroke();
  wd.strokeStyle = lineInk;
  wd.beginPath(); wd.moveTo(356, 674); wd.lineTo(404, 674); wd.moveTo(380, 674); wd.lineTo(380, 696); wd.moveTo(368, 696); wd.lineTo(392, 696); wd.stroke();
  wd.fillStyle = '#0f172a'; wd.fillText('HPS 610', 380, 642);

  // LPS 48 PSI
  wd.strokeStyle = ctrlInk;
  wd.beginPath(); wd.moveTo(404, 674); wd.lineTo(454, 674); wd.stroke();
  wd.strokeStyle = lineInk;
  wd.beginPath(); wd.moveTo(454, 674); wd.lineTo(502, 674); wd.moveTo(478, 674); wd.lineTo(478, 696); wd.moveTo(466, 696); wd.lineTo(490, 696); wd.stroke();
  wd.fillStyle = '#0f172a'; wd.fillText('LPS 48', 478, 642);

  // CC1 Coil
  wd.strokeStyle = ctrlInk;
  wd.beginPath(); wd.moveTo(502, 674); wd.lineTo(558, 674); wd.stroke();
  wd.fillStyle = '#fef9c3';
  wd.strokeStyle = '#a16207';
  wd.lineWidth = 4;
  wd.beginPath(); wd.arc(592, 674, 34, 0, Math.PI * 2); wd.fill(); wd.stroke();
  wd.fillStyle = '#0f172a'; wd.font = 'bold 18px monospace'; wd.fillText('CC1', 592, 674);
  wd.font = 'bold 12px monospace'; wd.fillText('REF 100', 592, 694);
  wd.strokeStyle = ctrlInk;
  wd.beginPath(); wd.moveTo(626, 674); wd.lineTo(692, 674); wd.stroke();

  // Wire Color Key
  wd.fillStyle = '#334155';
  wd.font = 'bold 15px monospace';
  wd.fillText('BK=BLACK  RD=RED  YL=YELLOW  BL=BLUE  PR=PURPLE  OR=ORANGE  BR=BROWN', 384, 796);

  // Warning Banner
  wd.fillStyle = '#fef3c7';
  wd.fillRect(36, 822, 696, 78);
  wd.strokeStyle = shuntInk;
  wd.lineWidth = 4;
  wd.strokeRect(36, 822, 696, 78);
  wd.fillStyle = '#9a3412';
  wd.font = 'bold 19px sans-serif';
  wd.fillText('WARNING: 1-POLE CONTACTOR SHUNTS L2 TO T2!', 384, 855);
  wd.font = 'bold 15px monospace';
  wd.fillText('T2 & CAP C REMAIN LIVE WHEN COIL IS DE-ENERGIZED.', 384, 882);

  // Interactive hint footer
  wd.fillStyle = '#0f3d7a';
  wd.font = 'bold 15px monospace';
  wd.fillText('CLICK STICKER (OR PRESS L) TO TRACE LIVE 2D FLOW', 384, 926);
  const wiringDiagram = finalizeTex(wdC);

  // 3. NFPA 70E Arc-Flash / Shock Warning
  const [nfC, nf] = makeCanvas(256, 160);
  nf.fillStyle = '#fb923c';
  nf.fillRect(0, 0, 256, 50);
  nf.fillStyle = '#fef3c7';
  nf.fillRect(0, 50, 256, 110);
  nf.strokeStyle = '#0f172a';
  nf.lineWidth = 6;
  nf.strokeRect(3, 3, 250, 154);
  nf.fillStyle = '#0f172a';
  nf.font = 'bold 24px sans-serif';
  nf.fillText('WARNING', 68, 34);
  nf.font = 'bold 14px sans-serif';
  nf.fillText('ARC FLASH & SHOCK HAZARD', 26, 78);
  nf.font = '13px monospace';
  nf.fillText('208/230V  1-PHASE', 58, 104);
  nf.fillText('VERIFY DEAD (NFPA 70E)', 36, 130);
  const nfpaLabel = finalizeTex(nfC);

  // 4. GHS A2L Mildly Flammable Diamond
  const [gC, g] = makeCanvas(192, 192);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 192, 192);
  g.strokeStyle = '#dc2626';
  g.lineWidth = 14;
  g.beginPath();
  g.moveTo(96, 14);
  g.lineTo(178, 96);
  g.lineTo(96, 178);
  g.lineTo(14, 96);
  g.closePath();
  g.fillStyle = '#ffffff';
  g.fill();
  g.stroke();
  g.fillStyle = '#0f172a';
  g.font = 'bold 34px sans-serif';
  g.fillText('A2L', 64, 98);
  g.font = 'bold 15px sans-serif';
  g.fillStyle = '#dc2626';
  g.fillText('FLAMMABLE', 48, 126);
  const ghsA2lLabel = finalizeTex(gC);

  // 4b. Combined Front Cabinet Decal (GHS A2L diamond + Carrier Nameplate in 1 draw call!)
  const [fcC, fc] = makeCanvas(640, 220);
  fc.clearRect(0, 0, 640, 220);
  fc.drawImage(gC, 8, 28, 164, 164);
  fc.drawImage(npC, 196, 10, 432, 200);
  const frontCabinetDecal = finalizeTex(fcC);

  // 5. Dual-Run Capacitor Top Label (C / HERM / FAN)
  const [ctC, ct] = makeCanvas(256, 256);
  ct.fillStyle = '#c8d0d8';
  ct.fillRect(0, 0, 256, 256);
  ct.strokeStyle = '#64748b';
  ct.lineWidth = 4;
  ct.beginPath();
  ct.arc(128, 128, 118, 0, Math.PI * 2);
  ct.stroke();
  ct.fillStyle = '#0f172a';
  ct.font = 'bold 26px sans-serif';
  ct.fillText('C', 118, 56);
  ct.font = 'bold 20px sans-serif';
  ct.fillText('HERM', 28, 194);
  ct.fillText('FAN', 180, 194);
  ct.font = 'bold 16px monospace';
  ct.fillText('45/5 µF 440V', 68, 134);
  const capTopLabel = finalizeTex(ctC);

  // 5b. Dual-Run Capacitor Brushed Sidewall Rating Label
  const [csC, cs] = makeCanvas(512, 256);
  cs.fillStyle = '#dbe2ea';
  cs.fillRect(0, 0, 512, 256);
  // Subtle brushed aluminum grain streaks
  for (let y = 0; y < 256; y += 3) {
    cs.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(100,116,139,0.08)';
    cs.fillRect(0, y, 512, 1.5);
  }
  // Top/bottom thin border accent bands + crisp terminal legend strip under the 3 blade clusters
  cs.fillStyle = '#0f3d7a';
  cs.fillRect(0, 0, 512, 42);
  cs.fillRect(0, 234, 512, 22);
  cs.textAlign = 'center';
  cs.fillStyle = '#fef08a';
  cs.font = 'bold 26px monospace';
  cs.fillText('HERM (3)   •   C (4)   •   FAN (2)', 256, 30);
  // Sidewall specification print centered for front (+Z) facing arc
  cs.fillStyle = '#0f172a';
  cs.font = 'bold 54px sans-serif';
  cs.fillText('45/5 µF ±5%', 256, 108);
  cs.fillStyle = '#0f3d7a';
  cs.font = 'bold 34px monospace';
  cs.fillText('440 VAC  •  50/60 Hz', 256, 150);
  cs.fillStyle = '#1e293b';
  cs.font = 'bold 26px monospace';
  cs.fillText('40/70/21   10,000 AFC', 256, 188);
  cs.fillStyle = '#334155';
  cs.font = 'bold 19px monospace';
  cs.fillText('DUAL RUN  •  NO PCB  •  SH P2', 256, 220);
  const capSideLabel = finalizeTex(csC);

  // 6. Eaton Contactor Legend
  const [clC, cl] = makeCanvas(256, 160);
  cl.fillStyle = '#1e293b';
  cl.fillRect(0, 0, 256, 160);
  cl.fillStyle = '#f8fafc';
  cl.font = 'bold 18px monospace';
  cl.fillText('T1           T2', 42, 32);
  cl.fillText('L1           L2', 42, 144);
  cl.fillStyle = '#f59e0b';
  cl.font = 'bold 14px sans-serif';
  cl.fillText('EATON C25CNB130T', 52, 76);
  cl.fillStyle = '#94a3b8';
  cl.font = '12px monospace';
  cl.fillText('1P+SHUNT  30A  24VAC', 44, 98);
  const contactorLegend = finalizeTex(clC);

  // 7. 60A Disconnect Label
  const [dlC, dl] = makeCanvas(256, 320);
  dl.fillStyle = '#cbd5e1';
  dl.fillRect(0, 0, 256, 320);
  dl.fillStyle = '#0f172a';
  dl.font = 'bold 22px sans-serif';
  dl.fillText('60A DISCONNECT', 32, 42);
  dl.fillStyle = '#dc2626';
  dl.font = 'bold 18px monospace';
  dl.fillText('LINE  L1   L2', 46, 90);
  dl.fillStyle = '#1e293b';
  dl.fillText('LOAD  L1   L2', 46, 270);
  dl.font = 'bold 14px sans-serif';
  dl.fillText('NEMA 3R NON-FUSED', 48, 302);
  const disconnectLabel = finalizeTex(dlC);

  // 7b. 60A Pull-Out T-Handle ON / OFF Faceplate Decal
  const [dhC, dh] = makeCanvas(256, 160);
  dh.fillStyle = '#0f172a';
  dh.fillRect(0, 0, 256, 160);
  dh.strokeStyle = '#475569';
  dh.lineWidth = 6;
  dh.strokeRect(4, 4, 248, 152);
  // Top ON badge
  dh.fillStyle = '#15803d';
  dh.fillRect(16, 16, 224, 52);
  dh.fillStyle = '#ffffff';
  dh.font = 'bold 36px sans-serif';
  dh.textAlign = 'center';
  dh.fillText('ON', 128, 54);
  // Center divider
  dh.fillStyle = '#94a3b8';
  dh.font = 'bold 15px monospace';
  dh.fillText('PULL FOR OFF', 128, 86);
  // Bottom OFF badge
  dh.fillStyle = '#b91c1c';
  dh.fillRect(16, 98, 224, 46);
  dh.fillStyle = '#ffffff';
  dh.font = 'bold 32px sans-serif';
  dh.fillText('OFF', 128, 132);
  const disconnectHandleLabel = finalizeTex(dhC);

  // 8. Subtle Concrete Pad Grain
  const [cpC, cp] = makeCanvas(256, 256);
  cp.fillStyle = '#94a3b8';
  cp.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = 135 + Math.floor(Math.random() * 40);
    cp.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    cp.fillRect(x, y, 2, 2);
  }
  const concretePad = finalizeTex(cpC, 3, 3);

  return {
    nameplate,
    frontCabinetDecal,
    wiringDiagram,
    nfpaLabel,
    ghsA2lLabel,
    capTopLabel,
    capSideLabel,
    contactorLegend,
    disconnectLabel,
    disconnectHandleLabel,
    concretePad,
    dispose: () => {
      nameplate.dispose();
      frontCabinetDecal.dispose();
      wiringDiagram.dispose();
      nfpaLabel.dispose();
      ghsA2lLabel.dispose();
      capTopLabel.dispose();
      capSideLabel.dispose();
      contactorLegend.dispose();
      disconnectLabel.dispose();
      disconnectHandleLabel.dispose();
      concretePad.dispose();
    }
  };
}
