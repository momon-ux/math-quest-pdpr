import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  browserSessionPersistence, getAuth, GoogleAuthProvider, onAuthStateChanged,
  setPersistence, signInWithPopup, signOut
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  get, getDatabase, push, ref, serverTimestamp, set, update
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js';
import { assignmentRoute, classroomLink, prepareImage } from './assignment-records.mjs';

const app = initializeApp(window.MathBinaFirebase, 'mathbina-classroom');
const auth = getAuth(app);
const database = getDatabase(app);
const el = (id) => document.getElementById(id);
const status = (message) => { el('status').textContent = message; };
const route = assignmentRoute(new URL(location.href));
const dateFormat = new Intl.DateTimeFormat('ms-MY', {dateStyle:'medium', timeStyle:'short', timeZone:'Asia/Kuching'});
let sessionEpoch = 0;
let imageEpoch = 0;
let pendingImage = '';
let reviewing = null;

const dataRef = (path) => ref(database, path);
const getValue = async (path) => (await get(dataRef(path))).val();
const assignmentsPath = (owner) => 'classAssignments/' + owner;
const assignmentPath = ({owner, id}) => assignmentsPath(owner) + '/' + id;
const reviewPath = ({owner, id}) => 'classSubmissions/' + owner + '/' + id;
const historyPath = (uid) => 'classHistory/' + uid;
const imagePath = (assignment, uid) => reviewPath(assignment) + '/' + uid;
const stamp = (timestamp) => dateFormat.format(new Date(timestamp));
const sorted = (items, field) => Object.entries(items || {}).sort((a, b) => b[1][field] - a[1][field]);

function makeLink({owner, id}) {
  const url = new URL('tugasan.html', location.href);
  url.searchParams.set('guru', owner);
  url.searchParams.set('tugasan', id);
  return url.href;
}

function listMessage(list, message) {
  const item = document.createElement('li');
  item.textContent = message;
  list.replaceChildren(item);
}

function emptyImage(id) {
  el(id).hidden = true;
  el(id).removeAttribute('src');
}

function clearView() {
  reviewing = null;
  pendingImage = '';
  imageEpoch++;
  for (const id of ['assignment','history','teacher','teacher-review','own-submission']) el(id).hidden = true;
  for (const id of ['history-list','teacher-list','submissions-list']) el(id).replaceChildren();
  el('submission-form').reset();
  el('submit-image').disabled = true;
  emptyImage('pending-image');
  el('own-submission-image').removeAttribute('src');
}

function accountStillActive(epoch) {
  return epoch === sessionEpoch && Boolean(auth.currentUser);
}

async function loadAssignment(uid, epoch) {
  if (!route) return;
  const [task, submission] = await Promise.all([
    getValue(assignmentPath(route)), getValue(imagePath(route, uid))
  ]);
  if (!accountStillActive(epoch)) return;
  if (!task) {
    status('Tugasan ini tidak ditemui. Semak pautan daripada guru.');
    return;
  }
  el('assignment-title').textContent = task.title;
  el('assignment-class').textContent = task.className + ' · Tahun ' + task.year;
  el('assignment-description').textContent = task.description;
  const focus = window.MathBinaTopics.label(task.mathTopic,task.year,'ms');
  el('assignment-math-focus').hidden = !focus;
  if (focus) el('assignment-math-focus').textContent = 'Fokus Matematik · ' + focus;
  const builder = new URL('./', location.href);
  builder.searchParams.set('binaGuru', route.owner);
  builder.searchParams.set('binaTugasan', route.id);
  builder.searchParams.set('binaTahun', String(task.year));
  if (focus) builder.searchParams.set('binaTopik', task.mathTopic);
  el('open-builder').href = builder.href;
  const classroom = classroomLink(task.classroomUrl);
  el('open-classroom').hidden = !classroom;
  if (classroom) el('open-classroom').href = classroom;
  renderReceipt(submission);
  el('assignment').hidden = false;
}

function renderReceipt(submission) {
  el('own-submission').hidden = !submission;
  if (!submission) return;
  el('own-submission-date').textContent = 'Sudah dihantar pada ' + stamp(submission.submittedAt);
  el('own-submission-image').src = submission.image;
}

async function loadHistory(uid, epoch) {
  const history = await getValue(historyPath(uid));
  if (!accountStillActive(epoch)) return;
  const records = Object.entries(history || {}).flatMap(([owner, tasks]) =>
    Object.entries(tasks).map(([id, record]) => ({owner, id, ...record})));
  records.sort((a, b) => b.submittedAt - a.submittedAt);
  const list = el('history-list');
  if (!records.length) {
    listMessage(list, 'Belum ada tugasan yang dihantar.');
    return;
  }
  list.replaceChildren(...records.map((record) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = makeLink(record);
    link.textContent = record.title;
    item.append(link, ' · ' + record.className + ' · Dihantar ' + stamp(record.submittedAt));
    return item;
  }));
}

async function loadTeacher(uid, epoch) {
  if ((await getValue('classroomTeachers/' + uid)) !== true || !accountStillActive(epoch)) return;
  const tasks = sorted(await getValue(assignmentsPath(uid)), 'createdAt');
  if (!accountStillActive(epoch)) return;
  const list = el('teacher-list');
  el('teacher').hidden = false;
  if (!tasks.length) {
    listMessage(list, 'Belum ada tugasan dicipta.');
    return;
  }
  list.replaceChildren(...tasks.map(([id, task]) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = task.title + ' · ' + task.className + ' · Tahun ' + task.year;
    button.addEventListener('click', () => review({owner:uid, id, title:task.title}).catch(showError));
    item.append(button);
    return item;
  }));
}

async function review(task) {
  reviewing = task;
  const epoch = sessionEpoch;
  const list = el('submissions-list');
  el('teacher-review-title').textContent = 'Penghantaran · ' + task.title;
  el('share-url').value = makeLink(task);
  el('teacher-review').hidden = false;
  listMessage(list, 'Memuatkan penghantaran…');
  const rows = sorted(await getValue(reviewPath(task)), 'submittedAt');
  if (!accountStillActive(epoch) || reviewing !== task) return;
  if (!rows.length) {
    listMessage(list, 'Belum ada penghantaran untuk tugasan ini.');
    return;
  }
  list.replaceChildren(...rows.map(([, record]) => {
    const item = document.createElement('li');
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = record.name + ' · ' + stamp(record.submittedAt);
    const image = document.createElement('img');
    image.alt = 'Gambar binaan ' + record.name;
    image.loading = 'lazy';
    image.src = record.image;
    details.append(summary, image);
    item.append(details);
    return item;
  }));
}

function showError(error) {
  const code = String(error?.code || '').toLowerCase();
  if (code.includes('permission_denied')) return status('Akaun ini tiada akses atau tetapan Tugasan Binaan belum diaktifkan.');
  if (code.includes('popup-closed')) return status('Tetingkap log masuk ditutup. Cikgu atau murid boleh cuba semula.');
  if (code.includes('popup-blocked')) return status('Pelayar menyekat tetingkap log masuk. Benarkan pop timbul dan cuba semula.');
  if (code.includes('operation-not-allowed') || code.includes('unauthorized-domain')) {
    return status('Log masuk Google untuk Tugasan Binaan belum diaktifkan pada laman ini.');
  }
  status('Sambungan terganggu. Cuba semula sebelum menutup halaman.');
}

el('sign-in').addEventListener('click', async () => {
  el('sign-in').disabled = true;
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({prompt: 'select_account'});
    await signInWithPopup(auth, provider);
  } catch (error) {
    showError(error);
  } finally {
    el('sign-in').disabled = false;
  }
});
el('sign-out').addEventListener('click', () => signOut(auth).catch(showError));
el('teacher').hidden = true;

el('submission-image').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  const attempt = ++imageEpoch;
  pendingImage = '';
  el('submit-image').disabled = true;
  emptyImage('pending-image');
  if (!file) return;
  try {
    const image = await prepareImage(file);
    if (attempt !== imageEpoch) return;
    pendingImage = image;
    el('pending-image').src = image;
    el('pending-image').hidden = false;
    el('submit-image').disabled = false;
    status('Semak gambar ini sebelum menghantarnya.');
  } catch (error) {
    if (attempt !== imageEpoch) return;
    status(error.message);
    event.target.value = '';
  }
});

el('submission-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const user = auth.currentUser;
  if (!user || !route || !pendingImage || el('submit-image').disabled) return;
  const epoch = sessionEpoch;
  const selectedImage = pendingImage;
  el('submit-image').disabled = true;
  el('submission-image').disabled = true;
  status('Gambar sedang dihantar…');
  try {
    const task = await getValue(assignmentPath(route));
    if (!accountStillActive(epoch)) return;
    if (!task) return status('Tugasan ini tidak lagi tersedia.');
    const submittedAt = serverTimestamp();
    const name = String(user.displayName || 'Murid').trim().slice(0,100) || 'Murid';
    await update(dataRef(), {
      [imagePath(route, user.uid)]: {name, image:selectedImage, submittedAt},
      [historyPath(user.uid) + '/' + route.owner + '/' + route.id]: {
        title:task.title, className:task.className, submittedAt
      }
    });
    if (!accountStillActive(epoch)) return;
    pendingImage = '';
    emptyImage('pending-image');
    event.target.reset();
    status('Gambar berjaya dihantar dan disimpan dalam Rekod Tugasan Saya.');
    await Promise.all([loadAssignment(user.uid, epoch), loadHistory(user.uid, epoch)]);
  } catch (error) {
    if (accountStillActive(epoch)) showError(error);
  } finally {
    el('submission-image').disabled = false;
    el('submit-image').disabled = !pendingImage;
  }
});

const yearField = el('create-assignment').elements.namedItem('year');
const topicField = el('assignment-math-topic');
function loadAssignmentTopics() {
  const year = Number(yearField.value);
  const topics = window.MathBinaTopics.forYear(year);
  topicField.replaceChildren(new Option('Tiada topik wajib', ''), ...topics.map((topic) =>
    new Option(window.MathBinaTopics.label(topic,year,'ms'), topic)));
  topicField.disabled = !topics.length;
}
yearField.addEventListener('change', loadAssignmentTopics);

el('create-assignment').addEventListener('submit', async (event) => {
  event.preventDefault();
  const user = auth.currentUser;
  if (!user || event.submitter.disabled) return;
  const epoch = sessionEpoch;
  const form = new FormData(event.target);
  const title = form.get('title').trim();
  const className = form.get('className').trim();
  const description = form.get('description').trim();
  const year = Number(form.get('year'));
  const mathTopic = form.get('mathTopic') || '';
  const inputUrl = form.get('classroomUrl').trim();
  const classroomUrl = classroomLink(inputUrl);
  if (!title || !className || !description || !Number.isInteger(year) || year < 1 || year > 6) {
    return status('Lengkapkan maklumat tugasan bagi Tahun 1 hingga Tahun 6.');
  }
  if (inputUrl && !classroomUrl) return status('Gunakan pautan tugasan classroom.google.com.');
  if (mathTopic && !window.MathBinaTopics.forYear(year).includes(mathTopic)) return status('Pilih topik untuk tahun yang sama.');
  event.submitter.disabled = true;
  try {
    const destination = push(dataRef(assignmentsPath(user.uid)));
    await set(destination, {title,className,description,year,mathTopic,classroomUrl,createdAt:serverTimestamp()});
    if (!accountStillActive(epoch)) return;
    event.target.reset();
    loadAssignmentTopics();
    status('Tugasan dicipta. Salin pautan untuk dikongsi dalam Google Classroom.');
    await Promise.all([loadTeacher(user.uid, epoch), review({owner:user.uid,id:destination.key,title})]);
  } catch (error) {
    if (accountStillActive(epoch)) showError(error);
  } finally {
    event.submitter.disabled = false;
  }
});

el('copy-link').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(el('share-url').value);
    status('Pautan MathBina disalin. Tampal di tugasan Google Classroom.');
  } catch {
    el('share-url').select();
    status('Pautan dipilih. Salin menggunakan menu pelayar.');
  }
});
el('refresh-submissions').addEventListener('click', () => {
  if (reviewing) review(reviewing).catch(showError);
});

try {
  await setPersistence(auth, browserSessionPersistence);
  onAuthStateChanged(auth, async (user) => {
    const epoch = ++sessionEpoch;
    clearView();
    el('sign-in').disabled = false;
    el('sign-in').hidden = Boolean(user);
    el('account').hidden = !user;
    el('account-name').textContent = user?.displayName || '';
    if (!user) {
      status('Masuk dengan akaun Google sekolah atau DELIMa untuk melihat tugasan dan rekod.');
      return;
    }
    status('');
    el('history').hidden = false;
    listMessage(el('history-list'), 'Memuatkan rekod…');
    const results = await Promise.allSettled([
      loadAssignment(user.uid, epoch), loadHistory(user.uid, epoch), loadTeacher(user.uid, epoch)
    ]);
    const failure = results.find((result) => result.status === 'rejected');
    if (failure && accountStillActive(epoch)) {
      listMessage(el('history-list'), 'Semak sambungan untuk memuat semula rekod.');
      showError(failure.reason);
    }
  }, showError);
} catch (error) {
  showError(error);
}
