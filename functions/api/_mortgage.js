// The mortgage schedule (BSI Murabaha, flat principal each month). Net worth counts the principal still outstanding;
// the payments still to come are shown as committed payments and are not subtracted a second time.
// Defaults match the schedule shown on the Assets page; each can be overridden in the environment.
export function mortgageSchedule(env = {}) {
  const principal = Number(env.MORT_PRINCIPAL ?? 600000000), monthly = Number(env.MORT_MONTHLY ?? 8015681.61), months = Number(env.MORT_MONTHS ?? 120);
  const first = String(env.MORT_FIRST_PAYMENT ?? "2024-10-25");
  return { principal, monthly, months, first, monthlyPrincipal: principal / months };
}
const addMonths = (iso, k) => { const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)) - 1 + k, d = Number(iso.slice(8, 10)); const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); const t = new Date(Date.UTC(y, m, Math.min(d, last))); return t.toISOString().slice(0, 10); };
// Payments made on or before `date`, the principal still outstanding, and the payments still to come.
export function mortgageAt(date, env = {}) {
  const s = mortgageSchedule(env); let paid = 0;
  while (paid < s.months && addMonths(s.first, paid) <= date) paid++;
  const remaining = s.months - paid;
  return { paid, remaining, principal_outstanding: Math.round(s.principal - s.monthlyPrincipal * paid), committed: Math.round(remaining * s.monthly), monthly: s.monthly, payoff: addMonths(s.first, s.months - 1) };
}
