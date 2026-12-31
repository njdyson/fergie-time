/** Least squares: what each column of X adds to y with the others held still. */
export function fit(X: number[][], y: number[]): { b: number[]; se: number[]; sd: number } {
  const n = X.length, k = X[0]!.length + 1;
  const mean = X[0]!.map((_, j) => X.reduce((s, r) => s + r[j]!, 0) / n);
  const A = Array.from({ length: k }, (_, i) => { const row = new Float64Array(2 * k + 1); row[k + 1 + i] = 1; return row; });
  const v = new Float64Array(k); v[0] = 1;
  let yy = 0;
  for (let r = 0; r < n; r++) {
    for (let j = 1; j < k; j++) v[j] = X[r]![j - 1]! - mean[j - 1]!;
    for (let i = 0; i < k; i++) { const a = A[i]!, vi = v[i]!; for (let j = 0; j < k; j++) a[j]! += vi * v[j]!; a[k]! += vi * y[r]!; }
    yy += y[r]! ** 2;
  }
  const xy = A.map((a) => a[k]!);
  for (let c = 0; c < k; c++) {
    let p = c; for (let i = c + 1; i < k; i++) if (Math.abs(A[i]![c]!) > Math.abs(A[p]![c]!)) p = i;
    [A[c], A[p]] = [A[p]!, A[c]!];
    const row = A[c]!, d = row[c]! || 1e-12; for (let j = 0; j < row.length; j++) row[j]! /= d;
    for (let i = 0; i < k; i++) { if (i === c) continue; const o = A[i]!, m = o[c]!; if (m) for (let j = 0; j < o.length; j++) o[j]! -= m * row[j]!; }
  }
  const b = A.map((a) => a[k]!), s2 = Math.max(0, yy - b.reduce((s, q, i) => s + q * xy[i]!, 0)) / Math.max(1, n - k);
  return { b: b.slice(1), se: b.map((_, i) => Math.sqrt(s2 * A[i]![k + 1 + i]!)).slice(1), sd: Math.sqrt(s2) };
}
