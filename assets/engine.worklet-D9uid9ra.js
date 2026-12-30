// Synthèse du quatre-cylindres : impulsions d'échappement calées sur l'ordre d'allumage 1-3-4-2, guides d'onde pour la ligne d'échappement et l'admission.
class EngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [['rpm', 850, 0, 9000], ['load', 0, 0, 1], ['throttle', 0, 0, 1], ['diesel', 0, 0, 1], ['boost', 0, 0, 1]].map(([name, defaultValue, minValue, maxValue]) => ({ name, defaultValue, minValue, maxValue, automationRate: 'k-rate' })); }
  constructor() { super(); this.ph = 0; this.rpm = 850; this.load = 0; this.thr = 0; this.boost = 0; this.d1 = new Float32Array(2048); this.d2 = new Float32Array(2048); this.d3 = new Float32Array(1024); this.i = 0; this.lp1 = 0; this.lp2 = 0; this.lp3 = 0; this.hp = 0; this.hx = 0; this.n1 = 0; this.n2 = 0; this.tw = 0; this.cv = [1, 0.93, 1.05, 0.97]; this.jit = [0, 0, 0, 0]; this.last = -1; this.bp = [0, 0]; this.seed = 1; }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 1073741823.5 - 1; }
  process(_, outs, p) {
    const L = outs[0][0], R = outs[0][1] || L, I = outs[1]?.[0], n = L.length, sr = sampleRate, T = p.rpm[0], K = p.load[0], H = p.throttle[0], D = p.diesel[0], B = p.boost[0];
    for (let k = 0; k < n; k++) {
      this.rpm += (T - this.rpm) * 0.0016; this.load += (K - this.load) * 0.0012; this.thr += (H - this.thr) * 0.002; this.boost += (B - this.boost) * 0.0004; const rp = this.rpm, ld = this.load; this.ph += rp / 120 / sr; if (this.ph >= 1) this.ph -= 1; const c4 = this.ph * 4, cyl = c4 | 0, x = c4 - cyl; if (cyl !== this.last) { this.last = cyl; this.jit[cyl] = 1 + this.rnd() * (0.035 + 0.10 * (1 - Math.min(1, rp / 2200)) + 0.05 * D); }
      const w = this.rnd(); this.n1 += (w - this.n1) * 0.35; this.n2 += (w - this.n2) * 0.06; const amp = this.cv[cyl] * this.jit[cyl], sharp = 5 + 15 * ld + 9 * D;
      // Bouffée d'échappement + détente, puis souffle turbulent
      let pulse = amp * (Math.exp(-x * sharp) * Math.sin(Math.min(1, x * 7) * 3.1416) * (0.55 + 1.35 * ld) - 0.30 * Math.exp(-((x - 0.42) ** 2) * 60) * (1 - 0.5 * ld)); pulse += this.n1 * Math.exp(-x * 7) * (0.10 + 0.34 * ld) * (0.35 + rp / 6500);
      if (D > 0.01) pulse += D * (Math.exp(-x * 55) * w * (0.95 - 0.35 * ld) + Math.exp(-x * 26) * Math.sin(x * 118) * 0.55) * (1.25 - Math.min(0.75, rp / 5200));
      // Ligne d'échappement : deux longueurs, pertes croissantes dans l'aigu
      const i = this.i, a = this.d1[(i - 233 + 2048) & 2047], b = this.d2[(i - 389 + 2048) & 2047]; this.lp1 += (a - this.lp1) * (0.30 + 0.35 * ld); this.lp2 += (b - this.lp2) * 0.26; this.d1[i & 2047] = pulse - this.lp1 * 0.62; this.d2[i & 2047] = pulse * 0.8 + this.lp2 * 0.55; let ex = pulse * 0.45 + this.lp1 * 0.55 + this.lp2 * 0.6;
      // Admission : résonance du caisson, très présente pied au plancher au-dessus de 4500 tr/min
      const inP = (Math.sin(this.ph * 25.1327) * 0.5 + Math.sin(this.ph * 50.265 + 0.7) * 0.32 + Math.sin(this.ph * 12.566 + 1.9) * 0.22 + Math.sin(this.ph * 75.398 + 2.2) * 0.16) * this.thr * (0.25 + ld) * (0.25 + (rp / 6200) ** 2) * (1 - 0.55 * D), q = this.d3[(i - 141 + 1024) & 1023]; this.lp3 += (q - this.lp3) * 0.5; this.d3[i & 1023] = inP + this.n2 * this.thr * 0.5 * (rp / 7000) + this.lp3 * 0.5;
      const mech = this.rnd() * 0.012 * (rp / 5000) + Math.sin(this.ph * 6.28318 * 17) * 0.011 * (rp / 6000) + Math.sin(this.ph * 6.28318 * 31) * 0.006 * (rp / 6000); this.tw += (0.021 + 0.16 * this.boost) * (1 + rp / 14000); const turbo = D * this.boost * (Math.sin(this.tw * 1.9) * 0.028 + this.n1 * 0.05 * this.boost);
      this.i = (i + 1) & 0xfffff; let y = ex * 0.85 + this.lp3 * 0.62 + mech + turbo; this.hp = 0.9965 * (this.hp + y - this.hx); this.hx = y; y = Math.tanh(this.hp * (1.15 + 0.5 * ld)) * 0.72; L[k] = y; R[k] = y; if (I) I[k] = Math.tanh((this.lp3 * 0.9 + ex * 0.35 + mech * 2.4 + turbo * 1.5) * 1.1) * 0.7;
    }
    return true;
  }
}
registerProcessor('c4-engine', EngineProcessor);
