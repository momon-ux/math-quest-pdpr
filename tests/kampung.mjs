import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {dateInput, displayVillageCode, newVillageCode, normalizeVillageCode, taskState, taskWindow, villageRoute} from '../kampung-model.mjs';

const fixedDay = taskWindow('2026-12-01', '2026-12-01');
assert.equal(new Date(fixedDay.opensAt).toISOString(), '2026-11-30T16:00:00.000Z');
assert.equal(new Date(fixedDay.closesAt).toISOString(), '2026-12-01T16:00:00.000Z');
assert.equal(taskState(fixedDay, fixedDay.opensAt - 1), 'Akan datang');
assert.equal(taskState(fixedDay, fixedDay.closesAt - 1), 'Sedang berjalan');
assert.equal(taskState(fixedDay, fixedDay.closesAt), 'Tamat');
assert.equal(taskWindow('2026-02-30', '2026-03-04'), null);
assert.equal(taskWindow('2026-12-02', '2026-12-01'), null);

const code = newVillageCode();
const otherCode = newVillageCode();
const task = '-P7YnSaCeOwO7IgY1vQr';
assert.equal(normalizeVillageCode(displayVillageCode(code).toLowerCase()), code);
assert.equal(normalizeVillageCode(code + '/'), '');
assert.deepEqual(villageRoute(new URL('https://example.com/?kampung=' + code + '&tugasan=' + task)), {code, task});

const host = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
if (!host) {
  console.log('Semakan kod dan tarikh Kampung lulus.');
  process.exit(0);
}
assert.match(host, /^(?:127\.0\.0\.1|localhost):\d+$/);
const namespace = 'demo-mathbina-' + Date.now();
const projectId = 'demo-mathbina';
const bodyPart = data => Buffer.from(JSON.stringify(data)).toString('base64url');
function token(uid, provider, verified = true) {
  const time = Math.floor(Date.now() / 1000);
  return bodyPart({alg:'none',typ:'JWT'}) + '.' + bodyPart({
    aud:projectId, iss:'https://securetoken.google.com/' + projectId, iat:time, exp:time + 3600,
    sub:uid, user_id:uid, auth_time:time, email_verified:verified, firebase:{sign_in_provider:provider}
  }) + '.';
}
const teacher = token('teacher', 'google.com');
const secondTeacher = token('teacher-2', 'google.com');
const studentA = token('student-a', 'anonymous');
const studentB = token('student-b', 'anonymous');
const studentOutside = token('outside', 'anonymous');
const unverified = token('teacher', 'google.com', false);
const villageRules = JSON.parse(await readFile(new URL('../kampung-database-rules.json', import.meta.url), 'utf8'));
const rules = {rules:{
  classroomTeachers: {'$uid': {'.read': 'auth.uid == $uid'}},
  ...villageRules
}};
let cases = 0;
async function request(label, method, path, auth, data, expected) {
  const url = new URL('http://' + host + '/' + path + '.json');
  url.searchParams.set('ns', namespace);
  if (auth && auth !== 'owner') url.searchParams.set('auth', auth);
  const response = await fetch(url, {
    method,
    headers: {'Content-Type':'application/json', ...(auth === 'owner' ? {Authorization:'Bearer owner'} : {})},
    body: data === undefined ? undefined : JSON.stringify(data)
  });
  const result = await response.json();
  if (expected) assert.equal(response.ok, true, label + ' ' + response.status + ' ' + JSON.stringify(result));
  else assert.ok([401,403].includes(response.status), label + ' ' + response.status + ' ' + JSON.stringify(result));
  cases++;
  return result;
}
await request('Pasang peraturan', 'PUT', '.settings/rules', 'owner', rules, true);
await request('Peranan guru ujian', 'PUT', 'classroomTeachers', 'owner', {teacher:true, 'teacher-2':true}, true);

const village = 'mathbinaVillages/' + code;
const member = (name) => village + '/members/' + name;
const lots = village + '/lots/' + task;
const taskPath = village + '/tasks/' + task;
const info = {title:'Kampung Ujian',owner:'teacher'};
const ownerPath = 'mathbinaVillageOwners/teacher/' + code;
const writeVillage = {[village + '/info']:info,[ownerPath]:true};
await request('Cipta kampung memerlukan guru', 'PATCH', '', studentA, writeVillage, false);
await request('Guru belum disahkan tidak boleh cipta', 'PATCH', '', unverified, writeVillage, false);
await request('Cipta kampung dan indeks bersama-sama', 'PATCH', '', teacher, writeVillage, true);
await request('Indeks mesti merujuk kampung milik guru', 'PUT', 'mathbinaVillageOwners/teacher-2/' + code, secondTeacher, true, false);
await request('Indeks guru milik sendiri', 'GET', 'mathbinaVillageOwners/teacher', teacher, undefined, true);
await request('Indeks guru bukan umum', 'GET', 'mathbinaVillageOwners/teacher', studentA, undefined, false);
await request('Kod tidak boleh disenaraikan', 'GET', 'mathbinaVillages', studentA, undefined, false);
await request('Kod palsu tidak boleh disertai', 'PUT', 'mathbinaVillages/' + otherCode + '/members/student-a', studentA, {alias:'Aina'}, false);
await request('Sebelum masuk murid tidak boleh lihat tugasan', 'GET', village + '/tasks', studentA, undefined, false);
await request('Tidak boleh cipta keahlian untuk murid lain', 'PUT', member('student-b'), studentA, {alias:'Aina'}, false);
await request('Murid pertama masuk dengan kod', 'PUT', member('student-a'), studentA, {alias:'Aina'}, true);
await request('Murid kedua masuk dengan kod yang sama', 'PUT', member('student-b'), studentB, {alias:'Badrul'}, true);
await request('Keahlian tidak boleh ditukar selepas masuk', 'PUT', member('student-b'), studentB, {alias:'Nama lain'}, false);
await request('Maklumat kampung tersedia kepada ahli', 'GET', village + '/info', studentA, undefined, true);
await request('Orang luar tidak boleh lihat maklumat kampung', 'GET', village + '/info', studentOutside, undefined, false);

const now = Date.now();
const today = dateInput(now);
const tomorrow = dateInput(now + 86400000);
const yesterday = dateInput(now - 86400000);
const assignment = {title:'Kandang Lembu', brief:'Bina pagar dan satu pintu masuk.'};
await request('Guru lain tidak boleh tetapkan tugasan', 'PUT', taskPath, secondTeacher, {...assignment, ...taskWindow(today,today)}, false);
await request('Murid tidak boleh tetapkan tugasan', 'PUT', taskPath, studentA, {...assignment, ...taskWindow(today,today)}, false);
await request('Guru tidak boleh simpan tarikh terbalik', 'PUT', taskPath, teacher, {...assignment, opensAt:fixedDay.closesAt, closesAt:fixedDay.opensAt}, false);
await request('Guru boleh tetapkan tugasan akan datang', 'PUT', taskPath, teacher, {...assignment, ...taskWindow(tomorrow,tomorrow)}, true);
const blocks = JSON.stringify([{x:2,y:0,z:0,type:'wood_wall',rotation:0}]);
const submission = {alias:'Aina', blocks, publishedAt:{'.sv':'timestamp'}};
await request('Murid tidak boleh hantar sebelum tarikh mula', 'PUT', lots + '/student-a', studentA, submission, false);
await request('Guru boleh edit tarikh dan arahan', 'PUT', taskPath, teacher, {...assignment, ...taskWindow(today,today)}, true);
assert.equal((await request('Murid boleh baca arahan cikgu', 'GET', taskPath, studentB, undefined, true)).brief, assignment.brief);
await request('Murid tidak boleh hantar ke lot orang lain', 'PUT', lots + '/student-b', studentA, submission, false);
await request('Murid tidak boleh guna alias lain', 'PUT', lots + '/student-a', studentA, {...submission, alias:'Badrul'}, false);
await request('Murid boleh hantar binaan sendiri', 'PUT', lots + '/student-a', studentA, submission, true);
await request('Murid boleh hantar semula binaan sendiri', 'PUT', lots + '/student-a', studentA, submission, true);
assert.equal((await request('Murid kedua boleh lihat lot ahli sekampung', 'GET', lots, studentB, undefined, true))['student-a'].blocks, blocks);
await request('Guru pemilik boleh lihat lot', 'GET', lots, teacher, undefined, true);
await request('Guru lain tidak boleh lihat lot', 'GET', lots, secondTeacher, undefined, false);
await request('Orang luar tidak boleh lihat lot secara langsung', 'GET', lots + '/student-a', studentOutside, undefined, false);
await request('Orang tanpa log masuk tidak boleh lihat lot', 'GET', lots, undefined, undefined, false);
await request('Guru boleh tutup tugasan', 'PUT', taskPath, teacher, {...assignment, ...taskWindow(yesterday,yesterday)}, true);
await request('Murid tidak boleh hantar selepas tamat', 'PUT', lots + '/student-a', studentA, submission, false);
await request('Ahli masih boleh lihat binaan lepas', 'GET', lots, studentB, undefined, true);
console.log(cases + ' semakan peraturan dan akses Kampung lulus.');
