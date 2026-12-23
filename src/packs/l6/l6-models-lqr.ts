/** A cart with a pole that ends in a weight: masses in kg, length in m. */
export interface CartPole { cart: number; tip: number; length: number }
/** What a deviation costs: the four states (place, lean, speed, lean speed) and the motor force. */
export interface Weights { place: number; lean: number; speed: number; spin: number; force: number }

const G = 9.81, DT = 0.01, N = 4;

/**
 * The LQR gains for a cart with a pole: force = -(k0 place + k1 lean + k2 speed + k3 lean speed).
 * Solves the discrete Riccati equation by stepping it backwards until it settles.
 */
export class CartPoleLqr {
  readonly gains = new Float64Array(N);
  private readonly a = new Float64Array(N * N);
  private readonly b = new Float64Array(N);
  private readonly p = new Float64Array(N * N);
  private readonly pa = new Float64Array(N * N);
  private readonly pb = new Float64Array(N);
  private readonly q = new Float64Array(N);

  solve({ cart, tip, length }: CartPole, w: Weights): void {
    const { a, b, p, pa, pb, q, gains } = this;
    // The pole upright, for small leans: cart' = (F - tip g lean) / cart, lean'' = ((cart + tip) g lean - F) / (cart length)
    a.fill(0);
    for (let i = 0; i < N; i++) a[i * 5] = 1;
    a[2] = a[7] = DT;
    a[9] = (-DT * tip * G) / cart;
    a[13] = (DT * (cart + tip) * G) / (cart * length);
    b[0] = b[1] = 0;
    b[2] = DT / cart;
    b[3] = -DT / (cart * length);
    q[0] = w.place * DT;
    q[1] = w.lean * DT;
    q[2] = w.speed * DT;
    q[3] = w.spin * DT;
    p.fill(0);
    for (let i = 0; i < N; i++) p[i * 5] = q[i];
    for (let round = 0; round < 3000; round++) {
      let s = w.force * DT, change = 0;
      for (let i = 0; i < N; i++) {
        pb[i] = 0;
        for (let k = 0; k < N; k++) pb[i] += p[N * i + k] * b[k];
        s += b[i] * pb[i];
        for (let j = 0; j < N; j++) {
          pa[N * i + j] = 0;
          for (let k = 0; k < N; k++) pa[N * i + j] += p[N * i + k] * a[N * k + j];
        }
      }
      for (let j = 0; j < N; j++) {
        let k = 0;
        for (let i = 0; i < N; i++) k += pb[i] * a[N * i + j];
        k /= s;
        change = Math.max(change, Math.abs(k - gains[j]) / (1 + Math.abs(k)));
        gains[j] = k;
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        let sum = i === j ? q[i] : 0;
        for (let k = 0; k < N; k++) sum += a[N * k + i] * pa[N * k + j];
        p[N * i + j] = sum - s * gains[i] * gains[j];
      }
      if (change < 1e-6) break;
    }
  }
}
