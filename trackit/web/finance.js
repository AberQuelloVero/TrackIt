export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addMonths(date, count) {
  const [year, month, day] = date.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1 + count, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.getUTCFullYear()}-${String(first.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
}

export function occurrences(rule, from, to) {
  if (!rule.start || !rule.interval || rule.interval < 1 || from > to) return [];
  const result = [];
  for (let n = 0; ; n++) {
    let date;
    if (rule.unit === 'day' || rule.unit === 'week') {
      const d = new Date(`${rule.start}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + n * rule.interval * (rule.unit === 'week' ? 7 : 1));
      date = d.toISOString().slice(0, 10);
    } else {
      date = addMonths(rule.start, n * rule.interval * (rule.unit === 'year' ? 12 : 1));
    }
    if (date > to || (rule.end && date > rule.end)) break;
    if (date >= from) result.push(date);
  }
  return result;
}

export function dueOccurrences(rules, transactions, to) {
  return rules.flatMap(rule => occurrences(rule, rule.start, to)
    .filter(date => !(rule.skippedDates || []).includes(date) && !transactions.some(t => t.recurrenceId === rule.id && t.date === date))
    .map(date => ({ rule, date })));
}

export function summarize(transactions) {
  const expenses = transactions.filter(t => t.type === 'expense');
  const income = transactions.filter(t => t.type === 'income').reduce((n, t) => n + t.amount, 0);
  const total = expenses.reduce((n, t) => n + t.amount, 0);
  const categories = Object.create(null);
  for (const t of expenses) categories[t.category || 'Senza categoria'] = (categories[t.category || 'Senza categoria'] || 0) + t.amount;
  return { income, expenses: total, balance: income - total, categories,
    recurring: expenses.filter(t => t.recurrenceId).reduce((n, t) => n + t.amount, 0) };
}

export function forecast(transactions, rules, start, months = 3) {
  const past = transactions.filter(t => t.date < start);
  const spontaneous = past.length ? summarize(past.filter(t => !t.recurrenceId)).expenses / new Set(past.map(t => t.date.slice(0, 7))).size : 0;
  return Array.from({ length: months }, (_, i) => {
    const month = addMonths(`${start.slice(0, 7)}-01`, i);
    const end = addMonths(month, 1);
    const last = new Date(`${end}T00:00:00Z`);
    last.setUTCDate(last.getUTCDate() - 1);
    const from = i === 0 && start > month ? start : month;
    const scheduled = rules.flatMap(rule => occurrences(rule, from, last.toISOString().slice(0, 10))
      .filter(date => !(rule.skippedDates || []).includes(date) && !transactions.some(t => t.recurrenceId === rule.id && t.date === date))
      .map(() => rule));
    const recorded = transactions.filter(t => t.date >= from && t.date < end);
    const totals = summarize(recorded);
    return { month, expense: spontaneous + totals.expenses + scheduled.filter(r => r.type === 'expense').reduce((n, r) => n + r.amount, 0),
      income: totals.income + scheduled.filter(r => r.type === 'income').reduce((n, r) => n + r.amount, 0) };
  });
}
