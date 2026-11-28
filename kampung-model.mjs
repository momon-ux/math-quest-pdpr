const day = 24 * 60 * 60 * 1000;
const codePattern = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$/;
const taskPattern = /^[-A-Za-z0-9_]{20}$/;
const dateFormatter = new Intl.DateTimeFormat('ms-MY', {
  dateStyle: 'medium', timeZone: 'Asia/Kuching'
});

export function normalizeVillageCode(value) {
  const code = String(value || '').trim().toUpperCase().replace(/[\s-]/g, '');
  return codePattern.test(code) ? code : '';
}

export function displayVillageCode(code) {
  return code.match(/.{4}/g).join('-');
}

export function newVillageCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => alphabet[byte % 32]).join('');
}

export function villageRoute(url) {
  const code = normalizeVillageCode(url.searchParams.get('kampung'));
  const task = url.searchParams.get('tugasan') || '';
  return {code, task: code && taskPattern.test(task) ? task : ''};
}

function dateStart(value) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return NaN;
  const time = Date.parse(value + 'T00:00:00+08:00');
  const actualDate = Number.isFinite(time) && new Date(time + 8 * 3600000).toISOString().slice(0, 10);
  return actualDate === value ? time : NaN;
}

export function taskWindow(start, end) {
  const opensAt = dateStart(start);
  const closesAt = dateStart(end) + day;
  return closesAt > opensAt ? {opensAt, closesAt} : null;
}

export function taskState(task, now) {
  if (now < task.opensAt) return 'Akan datang';
  return now < task.closesAt ? 'Sedang berjalan' : 'Tamat';
}

export function taskDates(task) {
  return dateFormatter.format(new Date(task.opensAt)) + ' hingga ' + dateFormatter.format(new Date(task.closesAt - 1));
}

export function dateInput(time) {
  return new Date(time + 8 * 3600000).toISOString().slice(0, 10);
}
