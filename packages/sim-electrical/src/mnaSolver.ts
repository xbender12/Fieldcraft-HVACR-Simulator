import { Complex, cAbs, cAdd, cDiv, cMake, cMul, cSub } from './complex.js';

interface VSourceDef {
  pos: number; // 0-based index, -1 means reference GND
  neg: number;
  voltage: Complex;
}

interface TransformerDef {
  pPos: number;
  pNeg: number;
  sPos: number;
  sNeg: number;
  ratio: number; // Vp / Vs
}

export interface MnaSolution {
  nodeVoltages: Map<string, Complex>;
  sourceCurrents: Complex[];
  transformerPrimaryCurrents: Complex[];
  omega: number;
}

/**
 * Pure Complex Modified Nodal Analysis (MNA) solver.
 * Solves [[Y, B], [C, D]] * [v, i_e]^T = [i_ext, e]^T using Gaussian elimination with partial pivoting.
 * ZERO DOM or Three.js dependencies.
 */
export class MnaSolver {
  private nodeIndex = new Map<string, number>();
  private nodeNames: string[] = [];
  private vSources: VSourceDef[] = [];
  private transformers: TransformerDef[] = [];
  private admittances: Array<{ a: number; b: number; y: Complex }> = [];
  private iSources: Array<{ from: number; to: number; i: Complex }> = [];

  public readonly groundName: string;

  constructor(groundName = 'GND') {
    this.groundName = groundName;
  }

  public clear(): void {
    this.nodeIndex.clear();
    this.nodeNames = [];
    this.vSources = [];
    this.transformers = [];
    this.admittances = [];
    this.iSources = [];
  }

  private getNode(name: string): number {
    if (name === this.groundName) return -1;
    let idx = this.nodeIndex.get(name);
    if (idx === undefined) {
      idx = this.nodeNames.length;
      this.nodeNames.push(name);
      this.nodeIndex.set(name, idx);
    }
    return idx;
  }

  public ensureNode(name: string): void {
    this.getNode(name);
  }

  public stampAdmittance(nodeA: string, nodeB: string, y: Complex): void {
    const a = this.getNode(nodeA);
    const b = this.getNode(nodeB);
    this.admittances.push({ a, b, y });
  }

  public stampResistor(nodeA: string, nodeB: string, resistanceOhm: number): void {
    const safeR = Math.max(resistanceOhm, 1e-6);
    this.stampAdmittance(nodeA, nodeB, cMake(1 / safeR, 0));
  }

  public stampCapacitor(nodeA: string, nodeB: string, capacitanceF: number, omega: number): void {
    if (omega === 0) {
      // Tiny leakage conductance keeps floating capacitor nodes numerically non-singular in DC pass.
      this.stampAdmittance(nodeA, nodeB, cMake(1e-12, 0));
      return;
    }
    this.stampAdmittance(nodeA, nodeB, cMake(0, omega * capacitanceF));
  }

  public stampImpedance(nodeA: string, nodeB: string, z: Complex): void {
    const y = cDiv(cMake(1, 0), z);
    this.stampAdmittance(nodeA, nodeB, y);
  }

  public stampInductor(nodeA: string, nodeB: string, rwOhm: number, lwHenry: number, omega: number): void {
    const z = cMake(Math.max(rwOhm, 1e-6), omega * lwHenry);
    this.stampImpedance(nodeA, nodeB, z);
  }

  public stampCurrentSource(fromNode: string, toNode: string, current: Complex): void {
    const from = this.getNode(fromNode);
    const to = this.getNode(toNode);
    this.iSources.push({ from, to, i: current });
  }

  public stampVoltageSource(posNode: string, negNode: string, voltage: Complex): number {
    const pos = this.getNode(posNode);
    const neg = this.getNode(negNode);
    const idx = this.vSources.length;
    this.vSources.push({ pos, neg, voltage });
    return idx;
  }

  /**
   * Ideal transformer constraint: (v_p+ - v_p-) - ratio * (v_s+ - v_s-) = 0
   * Secondary current equation: i_s = -ratio * i_p
   */
  public stampIdealTransformer(
    pPosNode: string,
    pNegNode: string,
    sPosNode: string,
    sNegNode: string,
    ratio: number
  ): number {
    const pPos = this.getNode(pPosNode);
    const pNeg = this.getNode(pNegNode);
    const sPos = this.getNode(sPosNode);
    const sNeg = this.getNode(sNegNode);
    const idx = this.transformers.length;
    this.transformers.push({ pPos, pNeg, sPos, sNeg, ratio });
    return idx;
  }

  public solve(omega: number): MnaSolution {
    const nNodes = this.nodeNames.length;
    const nV = this.vSources.length;
    const nT = this.transformers.length;
    const dim = nNodes + nV + nT;

    const A: Complex[][] = Array.from({ length: dim }, () =>
      Array.from({ length: dim }, () => cMake(0, 0))
    );
    const rhs: Complex[] = Array.from({ length: dim }, () => cMake(0, 0));

    // Tiny gmin to ground prevents singularity on completely disconnected floating nodes
    const gMin = 1e-12;
    for (let i = 0; i < nNodes; i++) {
      A[i][i].re += gMin;
    }

    // Stamp admittances (Y)
    for (const { a, b, y } of this.admittances) {
      if (a >= 0) {
        A[a][a].re += y.re;
        A[a][a].im += y.im;
      }
      if (b >= 0) {
        A[b][b].re += y.re;
        A[b][b].im += y.im;
      }
      if (a >= 0 && b >= 0) {
        A[a][b].re -= y.re;
        A[a][b].im -= y.im;
        A[b][a].re -= y.re;
        A[b][a].im -= y.im;
      }
    }

    // Stamp independent current sources (current leaves `from` and enters `to`)
    for (const { from, to, i } of this.iSources) {
      if (from >= 0) {
        rhs[from].re -= i.re;
        rhs[from].im -= i.im;
      }
      if (to >= 0) {
        rhs[to].re += i.re;
        rhs[to].im += i.im;
      }
    }

    // Stamp independent voltage sources
    for (let k = 0; k < nV; k++) {
      const row = nNodes + k;
      const { pos, neg, voltage } = this.vSources[k];
      if (pos >= 0) {
        A[pos][row].re += 1;
        A[row][pos].re += 1;
      }
      if (neg >= 0) {
        A[neg][row].re -= 1;
        A[row][neg].re -= 1;
      }
      rhs[row] = { re: voltage.re, im: voltage.im };
    }

    // Stamp ideal transformers
    for (let k = 0; k < nT; k++) {
      const row = nNodes + nV + k;
      const { pPos, pNeg, sPos, sNeg, ratio } = this.transformers[k];
      if (pPos >= 0) {
        A[pPos][row].re += 1;
        A[row][pPos].re += 1;
      }
      if (pNeg >= 0) {
        A[pNeg][row].re -= 1;
        A[row][pNeg].re -= 1;
      }
      if (sPos >= 0) {
        A[sPos][row].re -= ratio;
        A[row][sPos].re -= ratio;
      }
      if (sNeg >= 0) {
        A[sNeg][row].re += ratio;
        A[row][sNeg].re += ratio;
      }
    }

    // Gaussian elimination with partial pivoting
    for (let col = 0; col < dim; col++) {
      let pivotRow = col;
      let maxAbs = cAbs(A[col][col]);
      for (let r = col + 1; r < dim; r++) {
        const mag = cAbs(A[r][col]);
        if (mag > maxAbs) {
          maxAbs = mag;
          pivotRow = r;
        }
      }

      if (pivotRow !== col) {
        const tmpRow = A[col];
        A[col] = A[pivotRow];
        A[pivotRow] = tmpRow;
        const tmpRhs = rhs[col];
        rhs[col] = rhs[pivotRow];
        rhs[pivotRow] = tmpRhs;
      }

      const pivot = A[col][col];
      if (cAbs(pivot) < 1e-18) {
        continue;
      }

      for (let r = col + 1; r < dim; r++) {
        if (cAbs(A[r][col]) < 1e-24) continue;
        const factor = cDiv(A[r][col], pivot);
        A[r][col] = cMake(0, 0);
        for (let c = col + 1; c < dim; c++) {
          A[r][c] = cSub(A[r][c], cMul(factor, A[col][c]));
        }
        rhs[r] = cSub(rhs[r], cMul(factor, rhs[col]));
      }
    }

    // Back substitution
    const x: Complex[] = Array.from({ length: dim }, () => cMake(0, 0));
    for (let r = dim - 1; r >= 0; r--) {
      let sum = rhs[r];
      for (let c = r + 1; c < dim; c++) {
        sum = cSub(sum, cMul(A[r][c], x[c]));
      }
      const diag = A[r][r];
      x[r] = cAbs(diag) < 1e-18 ? cMake(0, 0) : cDiv(sum, diag);
    }

    const nodeVoltages = new Map<string, Complex>();
    nodeVoltages.set(this.groundName, cMake(0, 0));
    for (let i = 0; i < nNodes; i++) {
      nodeVoltages.set(this.nodeNames[i], x[i]);
    }

    const sourceCurrents = x.slice(nNodes, nNodes + nV);
    const transformerPrimaryCurrents = x.slice(nNodes + nV, dim);

    return {
      nodeVoltages,
      sourceCurrents,
      transformerPrimaryCurrents,
      omega
    };
  }
}

export function getNodeDiff(solution: MnaSolution, nodeA: string, nodeB: string): Complex {
  const va = solution.nodeVoltages.get(nodeA) ?? cMake(0, 0);
  const vb = solution.nodeVoltages.get(nodeB) ?? cMake(0, 0);
  return cSub(va, vb);
}

export function getNodeVoltageMag(solution: MnaSolution, nodeA: string, nodeB: string): number {
  return cAbs(getNodeDiff(solution, nodeA, nodeB));
}

export function addComplexCurrent(a: Complex, b: Complex): Complex {
  return cAdd(a, b);
}
