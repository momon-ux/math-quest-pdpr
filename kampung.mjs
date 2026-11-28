import {
  dateInput, displayVillageCode, newVillageCode, normalizeVillageCode, taskDates, taskState, taskWindow, villageRoute
} from './kampung-model.mjs';

const byId = id => document.getElementById(id);
const dialog = byId('village-dialog');
const game = window.MathBinaVillageGame;
const route = villageRoute(new URL(location.href));
let servicesPromise;
let teacherSession;
let village;
let selectedTask = '';
let editingTask = '';
let viewRequest = 0;
let lotsRequest = 0;
let dialogProfile = '';
const databaseClocks = new WeakMap();

const say = message => { byId('village-status').textContent = message; };
const option = (label, value) => new Option(label, value);

function services() {
  servicesPromise ||= Promise.all([
    import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js')
  ]).then(([app, auth, database]) => ({app, auth, database})).catch(error => {
    servicesPromise = null;
    throw error;
  });
  return servicesPromise;
}

export async function session(name, student = false) {
  const sdk = await services();
  const app = sdk.app.getApps().find(item => item.name === name) ||
    sdk.app.initializeApp(window.MathBinaFirebase, name);
  const auth = sdk.auth.getAuth(app);
  await auth.authStateReady();
  if (student && !auth.currentUser) await sdk.auth.signInAnonymously(auth);
  const db = sdk.database.getDatabase(app);
  const ref = path => sdk.database.ref(db, path);
  if (!databaseClocks.has(db)) {
    const clock = {offset:0};
    databaseClocks.set(db, clock);
    sdk.database.onValue(ref('.info/serverTimeOffset'), snapshot => {
      clock.offset = Number(snapshot.val()) || 0;
    });
  }
  return {
    sdk, auth, user: auth.currentUser, now: () => Date.now() + databaseClocks.get(db).offset,
    read: async path => (await sdk.database.get(ref(path))).val(),
    watch: (path, handler, onError) => sdk.database.onValue(ref(path), snapshot => handler(snapshot.val()), onError),
    write: (path, value) => sdk.database.set(ref(path), value),
    update: patch => sdk.database.update(ref('/'), patch),
    nextTask: path => sdk.database.push(ref(path)).key
  };
}

const pathFor = code => 'mathbinaVillages/' + code;
const ownerIndex = uid => 'mathbinaVillageOwners/' + uid;
const recentKey = profile => 'MATHBINA_LAST_VILLAGE:' + profile.id;

function recentVillage(profile) {
  try { return profile ? normalizeVillageCode(localStorage.getItem(recentKey(profile))) : ''; }
  catch { return ''; }
}

function rememberVillage(profile, code) {
  try { localStorage.setItem(recentKey(profile), code); } catch {}
}

function describeError(error) {
  const code = String(error?.code || '').toLowerCase();
  if (code.includes('permission_denied') || code.includes('permission-denied')) {
    return 'Akses ditolak. Semak kod kampung, tarikh tugasan atau peranan akaun.';
  }
  if (code.includes('popup-closed')) return 'Tetingkap log masuk guru ditutup. Cikgu boleh cuba semula.';
  if (code.includes('unauthorized-domain') || code.includes('operation-not-allowed')) {
    return 'Kaedah log masuk ini belum tersedia pada laman MathBina ini.';
  }
  return error?.userMessage || 'Sambungan terganggu. Cuba semula.';
}

function showError(message) {
  throw Object.assign(new Error(message), {userMessage:message});
}

async function action(button, operation) {
  button.disabled = true;
  try { await operation(); }
  catch (error) {
    if (!error.userMessage) console.warn('Kampung MathBina:', error.code || error.name, error.message);
    say(describeError(error));
  }
  finally { button.disabled = false; }
}

function openDialog() {
  if (!dialog.open) dialog.showModal();
  const profile = game.profile();
  const switchedProfile = dialogProfile && dialogProfile !== (profile?.id || '');
  if (switchedProfile) {
    if (village && !village.teacher) clearVillage();
    byId('village-code').value = '';
    byId('village-alias').value = '';
    say('');
  }
  dialogProfile = profile?.id || '';
  if (!switchedProfile && !byId('village-code').value && route.code) {
    byId('village-code').value = displayVillageCode(route.code);
  }
  if (!byId('village-alias').value && profile) byId('village-alias').value = profile.alias;
  byId('village-recent').hidden = !recentVillage(profile);
}

function editor(task = null) {
  const form = byId('village-task-form');
  form.reset();
  editingTask = task ? selectedTask : '';
  byId('village-task-summary').textContent = task ? 'Edit tugasan' : 'Tetapkan tugasan';
  byId('village-reset-editor').hidden = !task;
  const today = dateInput(Date.now());
  form.elements.namedItem('title').value = task?.title || '';
  form.elements.namedItem('brief').value = task?.brief || '';
  form.elements.namedItem('start').value = task ? dateInput(task.opensAt) : today;
  form.elements.namedItem('end').value = task ? dateInput(task.closesAt - 1) : today;
}

function clearVillage() {
  village = null;
  selectedTask = '';
  viewRequest++;
  byId('village-content').hidden = true;
  byId('village-lots').replaceChildren();
  byId('village-task-select').replaceChildren();
}

async function enterVillage(current, code, teacher, preferredTask = '') {
  const request = ++viewRequest;
  const path = pathFor(code);
  const [info, tasks] = await Promise.all([current.read(path + '/info'), current.read(path + '/tasks')]);
  const now = current.now();
  if (request !== viewRequest) return;
  const ordered = Object.entries(tasks || {}).sort((a, b) => b[1].opensAt - a[1].opensAt);
  const nextTask = Object.hasOwn(tasks || {}, preferredTask) ? preferredTask :
    (ordered.find(([,task]) => taskState(task, now) === 'Sedang berjalan') ||
      ordered.filter(([,task]) => task.opensAt > now).at(-1) || ordered[0])?.[0] || '';
  village = {current, code, path, teacher, tasks};
  byId('village-title').textContent = info.title;
  byId('village-copy').hidden = !teacher;
  byId('village-copy').textContent = 'Salin kod ' + displayVillageCode(code);
  byId('village-task-editor').hidden = !teacher;
  byId('village-task-editor').open = teacher && !ordered.length;
  byId('village-edit').hidden = !teacher;
  byId('village-empty').hidden = Boolean(ordered.length);
  byId('village-task-view').hidden = !ordered.length;
  byId('village-task-select').replaceChildren(...ordered.map(([id, task]) =>
    option(task.title + ' · ' + taskState(task, now), id)));
  byId('village-content').hidden = false;
  editor();
  say('');
  if (nextTask) await selectTask(nextTask);
}

async function selectTask(id) {
  const view = village;
  const task = view?.tasks?.[id];
  if (!task) return;
  selectedTask = id;
  if (editingTask && id !== editingTask) editor();
  byId('village-task-select').value = id;
  const state = taskState(task, view.current.now());
  byId('village-task-date').textContent = taskDates(task) + ' · ' + state;
  byId('village-task-brief').textContent = task.brief;
  byId('village-build').hidden = view.teacher || state !== 'Sedang berjalan';
  byId('village-lots').replaceChildren();
  byId('village-lots-message').textContent = 'Memuatkan binaan…';
  const request = ++lotsRequest;
  const lots = await view.current.read(view.path + '/lots/' + id);
  if (request !== lotsRequest || view !== village) return;
  const cards = Object.values(lots || {}).sort((a,b) => a.alias.localeCompare(b.alias, 'ms')).flatMap(lot => {
    let voxels;
    try { voxels = game.cleanBlocks(JSON.parse(lot.blocks)); }
    catch { return []; }
    if (!voxels.length) return [];
    const entry = {displayName:lot.alias, voxels};
    const button = document.createElement('button');
    const image = document.createElement('canvas');
    image.width = 264;
    image.height = 152;
    image.setAttribute('aria-hidden', 'true');
    button.type = 'button';
    button.append(image, lot.alias + ' · Lihat lot 3D');
    game.drawLot(image, entry);
    button.addEventListener('click', () => {
      try {
        dialog.close();
        game.visitLot(entry);
      } catch (error) {
        openDialog();
        say(error.message);
      }
    });
    return [button];
  });
  byId('village-lots-message').textContent = cards.length ? '' : 'Belum ada binaan yang dihantar.';
  byId('village-lots').replaceChildren(...cards);
}

async function join(code, alias, allowEnrollment) {
  if (!code) showError('Semak kod 12 aksara yang cikgu kongsi.');
  const profile = game.profile(allowEnrollment);
  if (!profile) {
    byId('village-profile-button').hidden = false;
    showError('Isi nama dan pilih Tahun 1 hingga 6 dalam profil MathBina dahulu.');
  }
  byId('village-profile-button').hidden = true;
  say('Menyambung ke kampung…');
  const current = await session('mathbina-village-' + profile.id, allowEnrollment);
  if (!current.user) showError('Masuk kampung menggunakan kod cikgu dahulu.');
  const path = pathFor(code) + '/members/' + current.user.uid;
  if (!(await current.read(path))) {
    if (!allowEnrollment) showError('Masukkan kod dan nama pada lot untuk menyertai kampung.');
    const displayName = (alias || profile.alias).trim().replace(/\s+/g, ' ');
    if (displayName.length < 2) showError('Masukkan sekurang-kurangnya dua aksara untuk nama pada lot.');
    try { await current.write(path, {alias:displayName}); }
    catch (error) {
      if (!(await current.read(path))) throw error;
    }
  }
  dialogProfile = profile.id;
  rememberVillage(profile, code);
  byId('village-recent').hidden = false;
  byId('village-code').value = displayVillageCode(code);
  await enterVillage(current, code, false);
}

async function refreshTeacher(current, preferred = '') {
  const index = await current.read(ownerIndex(current.user.uid));
  const entries = await Promise.all(Object.keys(index || {}).map(async code => {
    const info = await current.read(pathFor(code) + '/info');
    return option(info.title, code);
  }));
  if (teacherSession !== current) return;
  byId('village-owned').replaceChildren(option('Pilih kampung', ''), ...entries);
  if (preferred) byId('village-owned').value = preferred;
}

async function showTeacher(current) {
  const user = current.user;
  byId('village-teacher-signin').hidden = Boolean(user);
  byId('village-teacher-signout').hidden = !user;
  if (!user) return;
  if (!(await current.read('classroomTeachers/' + user.uid))) {
    showError('Akaun ini belum diberi peranan Guru MathBina.');
  }
  teacherSession = current;
  byId('village-teacher').hidden = false;
  await refreshTeacher(current);
  say('');
}

byId('village-profile-button').addEventListener('click', () => {
  dialog.close();
  game.focusProfile();
});

const joinForm = byId('village-join');
joinForm.addEventListener('submit', event => {
  event.preventDefault();
  const code = joinForm.elements.namedItem('code');
  const alias = joinForm.elements.namedItem('alias');
  action(event.submitter, () => join(normalizeVillageCode(code.value), alias.value.trim(), true));
});

byId('village-resume').addEventListener('click', event => action(event.currentTarget, () =>
  join(recentVillage(game.profile()), '', false)));

byId('village-teacher-signin').addEventListener('click', event => action(event.currentTarget, async () => {
  const current = await session('mathbina-village-teacher');
  await current.sdk.auth.setPersistence(current.auth, current.sdk.auth.browserSessionPersistence);
  const provider = new current.sdk.auth.GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  await current.sdk.auth.signInWithPopup(current.auth, provider);
  current.user = current.auth.currentUser;
  await showTeacher(current);
}));

byId('village-teacher-signout').addEventListener('click', event => action(event.currentTarget, async () => {
  const current = teacherSession || await session('mathbina-village-teacher');
  await current.sdk.auth.signOut(current.auth);
  teacherSession = null;
  byId('village-teacher-signout').hidden = true;
  byId('village-teacher-signin').hidden = false;
  byId('village-teacher').hidden = true;
  if (village?.teacher) clearVillage();
  say('Guru sudah log keluar.');
}));

byId('village-create').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  action(event.submitter, async () => {
    const current = teacherSession;
    const title = form.elements.namedItem('title').value.trim();
    if (title.length < 3) showError('Masukkan nama kampung sekurang-kurangnya tiga aksara.');
    const code = newVillageCode();
    const owner = current.user.uid;
    await current.update({
      [pathFor(code) + '/info']:{title, owner},
      [ownerIndex(owner) + '/' + code]:true
    });
    if (teacherSession !== current) return;
    form.reset();
    await refreshTeacher(current, code);
    await enterVillage(current, code, true);
  });
});

byId('village-owned').addEventListener('change', event => {
  const code = event.target.value;
  if (code) enterVillage(teacherSession, code, true).catch(error => say(describeError(error)));
  else if (village?.teacher) clearVillage();
});

byId('village-copy').addEventListener('click', event => action(event.currentTarget, async () => {
  const code = displayVillageCode(village.code);
  try {
    await navigator.clipboard.writeText(code);
    say('Kod ' + code + ' disalin. Cikgu boleh kongsi dengan kelas.');
  } catch {
    say('Kod kampung ialah ' + code + '.');
  }
}));

byId('village-task-form').addEventListener('submit', event => {
  event.preventDefault();
  const fields = event.currentTarget.elements;
  action(event.submitter, async () => {
    const view = village;
    const title = fields.namedItem('title').value.trim();
    const brief = fields.namedItem('brief').value.trim();
    const dates = taskWindow(fields.namedItem('start').value, fields.namedItem('end').value);
    if (!dates) showError('Tarikh tamat mesti pada atau selepas tarikh mula.');
    if (title.length < 3 || brief.length < 3) showError('Isi tajuk binaan dan arahan cikgu.');
    const path = view.path + '/tasks';
    const id = editingTask || view.current.nextTask(path);
    await view.current.write(path + '/' + id, {title, brief, ...dates});
    if (view !== village) return;
    await enterVillage(view.current, view.code, true, id);
    say('Tugasan disimpan.');
  });
});

byId('village-edit').addEventListener('click', () => {
  editor(village.tasks[selectedTask]);
  byId('village-task-editor').open = true;
  byId('village-task-form').elements.namedItem('title').focus();
});
byId('village-reset-editor').addEventListener('click', () => editor());
byId('village-task-select').addEventListener('change', event =>
  selectTask(event.target.value).catch(error => say(describeError(error))));
byId('village-refresh').addEventListener('click', event => action(event.currentTarget, () =>
  enterVillage(village.current, village.code, village.teacher, selectedTask)));

byId('village-build').addEventListener('click', () => {
  const url = new URL(location.href);
  url.searchParams.delete('cabaran');
  url.searchParams.delete('visit');
  url.searchParams.set('kampung', village.code);
  url.searchParams.set('tugasan', selectedTask);
  location.assign(url.href);
});

async function openLotBuilder() {
  const profile = game.profile();
  const current = profile && await session('mathbina-village-' + profile.id);
  if (!current?.user) showError('Masuk kampung melalui kod cikgu dahulu.');
  const path = pathFor(route.code);
  const [task, member] = await Promise.all([
    current.read(path + '/tasks/' + route.task), current.read(path + '/members/' + current.user.uid)
  ]);
  if (!member || !task) showError('Tugasan kampung ini tidak tersedia untuk profil ini.');
  if (taskState(task, current.now()) !== 'Sedang berjalan') showError('Tugasan belum bermula atau sudah tamat.');
  game.prepareTask(task);
  const publish = byId('publish-village-lot');
  publish.hidden = false;
  publish.addEventListener('click', async () => {
    const blocks = game.cleanBlocks(game.getBlocks());
    if (!blocks.length) return window.showToast('Letakkan sekurang-kurangnya satu blok sebelum hantar.');
    publish.disabled = true;
    try {
      await current.write(path + '/lots/' + route.task + '/' + current.user.uid, {
        alias:member.alias, blocks:JSON.stringify(blocks), publishedAt:current.sdk.database.serverTimestamp()
      });
      window.showToast('Binaan dihantar. Guru dan ahli kampung boleh melihat lot ini.');
    } catch (error) {
      window.showToast(describeError(error));
    } finally {
      publish.disabled = false;
    }
  });
}

let restoringTeacher = false;
byId('open-village').addEventListener('click', async () => {
  openDialog();
  if (teacherSession || restoringTeacher) return;
  restoringTeacher = true;
  try { await showTeacher(await session('mathbina-village-teacher')); }
  catch (error) { say(describeError(error)); }
  finally { restoringTeacher = false; }
});

window.addEventListener('DOMContentLoaded', async () => {
  if (!route.code) return;
  if (route.task) {
    try {
      await openLotBuilder();
      return;
    } catch (error) {
      openDialog();
      say(describeError(error));
      byId('village-build').hidden = true;
      return;
    } finally {
      window.finishMathBinaStartup();
    }
  }
  openDialog();
  const profile = game.profile();
  if (recentVillage(profile) === route.code) {
    try { await join(route.code, '', false); }
    catch (error) { say(describeError(error)); }
  }
});
