// Pairs a GoPay statement with one or more Jago statements. A GoPay payment paid with Jago shows up in both; the Jago reference is the GoPay transaction id plus "-1" or "-2".
const base = (id) => String(id).replace(/-\d+$/, "");
export function mergeJago(statements) {
  const rows = []; statements.forEach((s) => s.rows.forEach((r) => rows.push({ ...r, statementPocket: s.meta.pocket || "?" })));
  rows.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const froms = statements.map((s) => s.from).filter(Boolean).sort(), tos = statements.map((s) => s.to).filter(Boolean).sort();
  return { rows, pockets: statements.map((s) => s.meta.pocket || "?"), from: froms[0] || null, to: tos[tos.length - 1] || null };
}
export function pairStatements(jago, gopay) {
  const jmap = new Map(); jago.rows.filter((r) => r.kind === "gopay").forEach((r) => { const k = base(r.ref); if (!jmap.has(k)) jmap.set(k, r); });
  const used = new Set(), matched = [], gopayOnly = [], saldo = [], issues = [];
  for (const g of gopay.rows) {
    if (g.unit !== "IDR") continue;
    if (g.funded !== "Jago") { saldo.push(g); continue; }
    const j = jmap.get(g.id);
    if (j && !used.has(j)) { used.add(j); matched.push({ gopay: g, jago: j, sameAmount: Math.abs(Math.abs(g.amount) - Math.abs(j.amount)) < 0.5 }); }
    else gopayOnly.push({ ...g, inJagoPeriod: !!jago.from && g.date >= jago.from && g.date <= jago.to });
  }
  const jagoGopayOnly = jago.rows.filter((r) => r.kind === "gopay" && !used.has(r)), jagoOther = jago.rows.filter((r) => r.kind !== "gopay");
  const sum = (a, f = (x) => x.amount) => a.reduce((t, x) => t + Math.abs(f(x)), 0);
  const diffs = matched.filter((m) => !m.sameAmount); if (diffs.length) issues.push({ level: "error", text: `${diffs.length} paired payment(s) have different amounts in the two statements` });
  if (gopayOnly.length) issues.push({ level: "warn", text: `${gopayOnly.length} GoPay payment(s) paid with Jago (Rp ${sum(gopayOnly)}) are not in the Jago file(s). Most likely they were paid from a pocket whose statement is not loaded.` });
  if (jagoGopayOnly.length) issues.push({ level: "warn", text: `${jagoGopayOnly.length} Jago GoPay payment(s) have no GoPay line. The GoPay file may not cover them.` });
  if (jago.from && gopay.from && (gopay.from < jago.from || gopay.to > jago.to)) issues.push({ level: "info", text: `The GoPay period (${gopay.from} to ${gopay.to}) is not inside the Jago period (${jago.from} to ${jago.to}).` });
  return { matched, gopayOnly, jagoGopayOnly, jagoOther, saldo, issues, totals: { matched: sum(matched, (m) => m.gopay.amount), gopayOnly: sum(gopayOnly), jagoGopayOnly: sum(jagoGopayOnly), saldo: sum(saldo) } };
}
