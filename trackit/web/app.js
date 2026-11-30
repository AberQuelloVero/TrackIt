import { today, dueOccurrences, summarize, forecast } from './finance.js';
import { LocalStore, HttpSyncAdapter, markChanged, syncPending } from './storage.js';

const store = new LocalStore();
let data;
try {
  data = store.load();
} catch {
  document.body.textContent = 'Impossibile leggere i dati locali. Non cancellare i dati del browser; ripristina una copia prima di continuare.';
  throw new Error('Dati locali non validi');
}
const $ = selector => document.querySelector(selector);
const money = amount => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(amount / 100);
const id = () => crypto.randomUUID();
const save = () => store.save(data);
const element = (tag, text, className) => {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
};
const empty = (container, text) => container.append(element('p', text, 'empty'));
const metric = (container, label, value) => {
  const row = element('div', '', 'metric');
  row.append(element('span', label), element('strong', value));
  container.append(row);
};
function recordFromRule(rule, date) {
  return markChanged({ id: id(), description: rule.description, amount: rule.amount, type: rule.type,
    category: rule.category, tags: [], payment: '', notes: '', date, recurrenceId: rule.id });
}
function processAutomatic() {
  const due = dueOccurrences(data.rules.filter(rule => rule.mode === 'auto'), data.transactions, today());
  if (due.length) {
    data.transactions.push(...due.map(({ rule, date }) => recordFromRule(rule, date)));
    save();
  }
}
function removeRecord(collection, record) {
  if (!confirm('Eliminare questa voce?')) return;
  if (collection === 'transactions' && record.recurrenceId) {
    data.rules = data.rules.map(rule => rule.id === record.recurrenceId
      ? markChanged({ ...rule, skippedDates: [...(rule.skippedDates || []), record.date] }) : rule);
  }
  data[collection] = data[collection].filter(item => item.id !== record.id);
  data.deleted.push(markChanged({ id: record.id, collection }));
  save();
  render();
}
function row(container, title, detail, amount, type, buttonText, action) {
  const item = element('div', '', 'row');
  const main = element('div', '', 'row-main');
  main.append(element('strong', title || 'Senza descrizione'), element('span', detail, 'muted'));
  const actions = element('div', '', 'row-actions');
  actions.append(element('strong', `${type === 'income' ? '+' : '−'} ${money(amount)}`, `amount-${type}`));
  const button = element('button', buttonText, 'secondary');
  button.type = 'button';
  button.addEventListener('click', action);
  actions.append(button);
  item.append(main, actions);
  container.append(item);
}
function selectedTransactions() {
  const granularity = $('#granularity').value;
  const period = $('#period').value;
  const query = $('#search').value.trim().toLocaleLowerCase();
  return data.transactions.filter(t => (granularity === 'year' ? t.date.slice(0, 4) === period : t.date.startsWith(period)) &&
    [t.description, t.category, t.payment, t.notes, ...(t.tags || [])].some(v => (v || '').toLocaleLowerCase().includes(query)))
    .sort((a, b) => b.date.localeCompare(a.date));
}
function render() {
  const selected = selectedTransactions();
  const totals = summarize(selected);
  const summary = $('#summary');
  summary.replaceChildren();
  for (const [label, value] of [['Entrate', totals.income], ['Spese', totals.expenses], ['Saldo', totals.balance]]) {
    const card = element('div', '', 'card');
    card.append(element('p', label), element('strong', money(value)));
    summary.append(card);
  }
  const list = $('#transactions');
  list.replaceChildren();
  $('#count').textContent = `${selected.length} movimenti`;
  if (!selected.length) empty(list, 'Nessun movimento in questo periodo. Inizia aggiungendone uno.');
  selected.forEach(t => row(list, t.description, [t.date, t.category, ...(t.tags || []), t.payment, t.notes].filter(Boolean).join(' · '),
    t.amount, t.type, 'Elimina', () => removeRecord('transactions', t)));

  const due = $('#due');
  due.replaceChildren();
  const manual = dueOccurrences(data.rules.filter(r => r.mode === 'manual'), data.transactions, today());
  if (manual.length) {
    const panel = element('div', '', 'panel');
    panel.append(element('h3', 'Da confermare'));
    manual.forEach(({ rule, date }) => row(panel, rule.description, date, rule.amount, rule.type, 'Conferma', () => {
      data.transactions.push(recordFromRule(rule, date)); save(); render();
    }));
    due.append(panel);
  }
  const rules = $('#rules');
  rules.replaceChildren();
  if (!data.rules.length) empty(rules, 'Nessuna ricorrenza impostata.');
  data.rules.forEach(r => row(rules, r.description, `Dal ${r.start} · ogni ${r.interval} ${r.unit} · ${r.mode === 'auto' ? 'automatica' : 'manuale'}${r.end ? ` · fino al ${r.end}` : ''}`,
    r.amount, r.type, 'Elimina', () => removeRecord('rules', r)));

  const stats = $('#stats');
  stats.replaceChildren();
  if (!selected.length) empty(stats, 'Aggiungi movimenti per vedere le statistiche.');
  else {
    const days = new Set(selected.map(t => t.date)).size;
    const months = new Set(selected.map(t => t.date.slice(0, 7))).size;
    const years = new Set(selected.map(t => t.date.slice(0, 4))).size;
    metric(stats, 'Spesa media per giorno con movimenti', money(totals.expenses / days));
    metric(stats, 'Spesa media per mese con movimenti', money(totals.expenses / months));
    metric(stats, 'Spesa media per anno con movimenti', money(totals.expenses / years));
    metric(stats, 'Ricorrenti / estemporanee', `${money(totals.recurring)} / ${money(totals.expenses - totals.recurring)}`);
    for (const [category, amount] of Object.entries(totals.categories).sort((a, b) => b[1] - a[1])) {
      const count = selected.filter(t => t.type === 'expense' && (t.category || 'Senza categoria') === category).length;
      metric(stats, `Media ${category} (${count} voci)`, money(amount / count));
    }
    const period = $('#period').value;
    const granularity = $('#granularity').value;
    const anchor = granularity === 'year' ? `${period}-01-01` : granularity === 'month' ? `${period}-01` : period;
    const previous = new Date(`${anchor}T00:00:00Z`);
    if (granularity === 'year') previous.setUTCFullYear(previous.getUTCFullYear() - 1);
    else if (granularity === 'month') previous.setUTCMonth(previous.getUTCMonth() - 1);
    else previous.setUTCDate(previous.getUTCDate() - 1);
    const prevKey = previous.toISOString().slice(0, granularity === 'year' ? 4 : granularity === 'month' ? 7 : 10);
    const query = $('#search').value.trim().toLocaleLowerCase();
    const prev = data.transactions.filter(t => t.date.startsWith(prevKey) && [t.description, t.category, t.payment, t.notes, ...(t.tags || [])].some(v => (v || '').toLocaleLowerCase().includes(query)));
    metric(stats, 'Spese rispetto al periodo precedente', `${money(totals.expenses - summarize(prev).expenses)} (${prevKey})`);
  }
  const projections = $('#forecast');
  projections.replaceChildren();
  projections.append(element('p', 'Spese stimate = media mensile delle spese non ricorrenti nei mesi storici con movimenti + movimenti futuri registrati + ricorrenze pianificate. Il mese corrente non è riproporzionato.', 'muted'));
  forecast(data.transactions, data.rules, today()).forEach(p => metric(projections, p.month.slice(0, 7), `Spese ${money(p.expense)} · Entrate ${money(p.income)}`));
  $('#sync-status').textContent = `${data.transactions.filter(t => t.syncState === 'pending').length + data.rules.filter(r => r.syncState === 'pending').length + data.deleted.length} modifiche da sincronizzare.`;
}

function formValues(form) {
  const values = Object.fromEntries(new FormData(form));
  values.amount = Math.round(Number(values.amount) * 100);
  if (!Number.isSafeInteger(values.amount) || values.amount <= 0) throw new Error('Inserisci un importo valido.');
  return values;
}
$('#transaction-form').elements.date.value = today();
$('#rule-form').elements.start.value = today();
$('#transaction-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const values = formValues(event.currentTarget);
    values.tags = values.tags.split(',').map(s => s.trim()).filter(Boolean);
    data.transactions.push(markChanged({ id: id(), ...values }));
    save(); event.currentTarget.reset(); event.currentTarget.elements.date.value = today(); render();
  } catch (error) { alert(error.message); }
});
$('#rule-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const values = formValues(event.currentTarget);
    values.interval = Number(values.interval);
    if (!Number.isSafeInteger(values.interval) || values.interval < 1 || (values.end && values.end < values.start)) throw new Error('Controlla intervallo e date.');
    data.rules.push(markChanged({ id: id(), ...values }));
    save(); processAutomatic(); event.currentTarget.reset(); event.currentTarget.elements.start.value = today(); render();
  } catch (error) { alert(error.message); }
});
function changePeriod() {
  const granularity = $('#granularity').value;
  const period = $('#period');
  period.type = granularity === 'day' ? 'date' : granularity === 'month' ? 'month' : 'number';
  period.min = granularity === 'year' ? '1000' : '';
  period.max = granularity === 'year' ? '9999' : '';
  period.value = today().slice(0, granularity === 'year' ? 4 : granularity === 'month' ? 7 : 10);
  render();
}
$('#granularity').addEventListener('change', changePeriod);
$('#period').addEventListener('input', () => {
  if ($('#period').value && ($('#granularity').value !== 'year' || /^\d{4}$/.test($('#period').value))) render();
});
$('#search').addEventListener('input', render);
$('#sync-form').elements.url.value = data.syncUrl;
$('#sync-form').addEventListener('submit', event => {
  event.preventDefault();
  const url = event.currentTarget.elements.url.value.trim();
  try {
    if (url) new HttpSyncAdapter(url);
    data.syncUrl = url; save(); $('#sync-status').textContent = 'Indirizzo salvato.';
  } catch (error) { $('#sync-status').textContent = error.message; }
});
$('#sync').addEventListener('click', async () => {
  try {
    if (!data.syncUrl) throw new Error('Configura prima un endpoint cloud.');
    $('#sync').disabled = true;
    const count = await syncPending(store, new HttpSyncAdapter(data.syncUrl));
    data = store.load(); render();
    $('#sync-status').textContent = `Sincronizzazione completata: ${count} modifiche inviate.`;
  } catch (error) { $('#sync-status').textContent = error.message; }
  finally { $('#sync').disabled = false; }
});
processAutomatic();
changePeriod();
