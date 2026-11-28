import {session} from './kampung.mjs?v=battle41';
import {displayVillageCode,newVillageCode,normalizeVillageCode} from './kampung-model.mjs';

const el = id => document.getElementById(id);
const dialog = el('battle-dialog');
const profile = window.MathBinaVillageGame;
const topics = window.MathBinaTopics;
const avatars = window.MathBinaAvatars;
const rounds = 5;
const sides = ['host','guest'];
let match;
let pending = false;

const say = text => { el('battle-status').textContent = text; };
const roomPath = code => 'mathbinaBattles/' + code;
const opponent = side => side === 'host' ? 'guest' : 'host';

function problem(message) {
  return Object.assign(new Error(message), {userMessage:message});
}

function connectionError(error) {
  if (error.userMessage) return error.userMessage;
  if (/permission.denied/i.test(String(error.code || error.message))) return 'Bilik tidak tersedia. Semak kod, tahun atau sama ada bilik sudah penuh.';
  return 'Sambungan terganggu. Cuba semula.';
}

function gradeTopics() {
  const player = profile.profile(dialog.open);
  const select = el('battle-topic');
  const year = player?.year;
  select.replaceChildren();
  for (const topic of topics.forYear(year)) select.add(new Option(topics.label(topic,year,'ms'),topic));
  el('battle-profile').hidden = Boolean(player);
  el('battle-menu').hidden = !player;
}

function makeQuestions(year,topic) {
  const questions = [];
  for(let attempt=0; attempt<50 && questions.length<rounds; attempt++) {
    const question=topics.generate(year,topic,'ms');
    if(question && !questions.some(item=>item.q===question.q)) {
      questions.push({q:question.q,opts:question.opts,ans:question.ans});
    }
  }
  while(questions.length<rounds) {
    const question=topics.generate(year,topic,'ms');
    if(!question) throw problem('Pilih topik untuk tahun ini.');
    questions.push({q:question.q,opts:question.opts,ans:question.ans});
  }
  return questions;
}

function readQuestions(setup) {
  if(!setup || !topics.forYear(setup.year).includes(setup.topic)) throw problem('Tugasan bilik ini tidak sah.');
  const questions = JSON.parse(setup.questions);
  if(!Array.isArray(questions) || questions.length!==rounds || !questions.every(item=>
    typeof item.q==='string' && item.q.length<=200 && Array.isArray(item.opts) && item.opts.length===3 &&
    item.opts.every(value=>typeof value==='string' && value.length<=120) && [0,1,2].includes(item.ans)
  )) throw problem('Soalan dalam bilik ini tidak tersedia.');
  return questions;
}

async function localPlayer() {
  const player = profile.profile(true);
  if(!player) throw problem('Isi profil pemain dahulu.');
  const cloud = await session('mathbina-village-' + player.id, true);
  return {player,cloud};
}

function battlePlayer(cloud, player) {
  return {uid:cloud.user.uid, alias:player.alias, avatar:player.avatar};
}

async function action(button, work) {
  if(pending) return;
  pending = true;
  button.disabled = true;
  try { await work(); }
  catch(error) { if(dialog.open) say(connectionError(error)); }
  finally {
    pending = false;
    button.disabled = false;
  }
}

function back() {
  if(match) match.stop.forEach(stop=>stop());
  match = null;
  el('battle-match').hidden = true;
  gradeTopics();
  say('');
}

function observe(state,path,handler) {
  state.stop.push(state.cloud.watch(state.path + path,value=>{
    if(match !== state) return;
    handler(value);
    showMatch(state).catch(error=>{if(match===state)say(connectionError(error));});
  },error=>{if(match===state)say(connectionError(error));}));
}

async function connect(cloud,code,setup,side) {
  const questions = readQuestions(setup);
  if(!dialog.open) return;
  back();
  const state = {cloud,code,setup,side,questions,path:roomPath(code),round:0,stop:[],cache:new Map(),version:0,progress:{},guest:null};
  match = state;
  el('battle-menu').hidden = true;
  el('battle-profile').hidden = true;
  el('battle-match').hidden = false;
  el('battle-code').value = displayVillageCode(code);
  el('battle-copy').textContent = displayVillageCode(code);
  el('battle-focus').textContent = 'Tahun ' + setup.year + ' · ' + topics.label(setup.topic,setup.year,'ms');
  observe(state,'/guest',guest=>{state.guest=guest;});
  observe(state,'/progress',progress=>{state.progress=progress||{};});
  await showMatch(state);
}

function showSide(side, player, score) {
  el('battle-' + side + '-name').textContent = player?.alias || 'Menunggu pemain';
  const portrait = el('battle-' + side + '-avatar');
  if(player) avatars.portrait(portrait,player.avatar);
  else { portrait.replaceChildren(); delete portrait.dataset.avatarModel; }
  el('battle-' + side + '-score').textContent = score;
  Array.from(el('battle-' + side + '-tower').children).forEach((block,i)=>block.classList.toggle('earned',i<score));
}

function roundResult(state,index) {
  if(!state.cache.has(index)) {
    const task = Promise.all(sides.map(side=>state.cloud.read(state.path + '/answers/' + side + '/' + index)))
      .catch(error=>{state.cache.delete(index);throw error;});
    state.cache.set(index,task);
  }
  return state.cache.get(index);
}

async function showMatch(state) {
  const version = ++state.version;
  const progress = state.progress;
  const complete = Math.min(progress.host || 0,progress.guest || 0,rounds);
  const results = await Promise.all(Array.from({length:complete},(_,index)=>roundResult(state,index)));
  if(match!==state || version!==state.version) return;
  const scores = sides.map((_,side)=>results.filter((row,i)=>row[side]===state.questions[i].ans).length);
  showSide('host',state.setup.host,scores[0]);
  showSide('guest',state.guest,scores[1]);
  const panel=el('battle-question-panel');
  panel.hidden=!state.guest;
  if(!state.guest) {
    say('Kongsi kod bilik. Perlawanan bermula apabila rakan masuk.');
    return;
  }
  say('');
  const question=state.questions[state.round];
  const options=el('battle-choices');
  const feedback=el('battle-feedback');
  const next=el('battle-next');
  next.hidden=true;
  options.replaceChildren();
  if(!question) {
    const mine=scores[sides.indexOf(state.side)];
    const theirs=scores[sides.indexOf(opponent(state.side))];
    el('battle-round').textContent='Tamat · ' + mine + '/' + rounds;
    el('battle-question').textContent=mine===theirs ? 'Seri!' : (mine>theirs ? 'Anda menang!' : 'Syabas, teruskan berlatih!');
    feedback.textContent='';
    return;
  }
  el('battle-round').textContent='Soalan ' + (state.round+1) + '/' + rounds;
  el('battle-question').textContent=question.q;
  const revealed=state.round<complete;
  const answered=(progress[state.side]||0)>state.round;
  const picked=revealed ? results[state.round][sides.indexOf(state.side)] : null;
  next.hidden=!revealed;
  next.textContent=state.round===rounds-1 ? 'Keputusan' : 'Seterusnya';
  feedback.textContent=revealed ? 'Jawapan betul · ' + question.opts[question.ans] :
    (answered ? 'Menunggu jawapan rakan…' : '');
  options.replaceChildren(...question.opts.map((label,i)=>{
    const button=document.createElement('button');
    button.type='button';
    button.textContent=label;
    button.disabled=answered;
    button.classList.toggle('answer-correct',revealed && i===question.ans);
    button.classList.toggle('answer-wrong',revealed && i===picked && i!==question.ans);
    button.addEventListener('click',()=>action(button,()=>submitAnswer(state,i)));
    return button;
  }));
}

async function submitAnswer(state,answer) {
  if(match!==state || (state.progress[state.side]||0)!==state.round) return;
  const path=state.path;
  await state.cloud.update({
    [path + '/answers/' + state.side + '/' + state.round]:answer,
    [path + '/progress/' + state.side]:state.round + 1
  });
}

el('open-battle').addEventListener('click',()=>{
  if(!dialog.open) dialog.showModal();
  gradeTopics();
});
el('battle-profile').addEventListener('click',()=>{
  dialog.close();
  profile.focusProfile();
});
el('battle-create').addEventListener('submit',event=>{
  event.preventDefault();
  action(event.submitter,async()=>{
    const {cloud,player}=await localPlayer();
    const topic=el('battle-topic').value;
    if(!topics.forYear(player.year).includes(topic)) throw problem('Pilih topik dahulu.');
    const code=newVillageCode();
    const setup={host:battlePlayer(cloud,player),year:player.year,topic,
      questions:JSON.stringify(makeQuestions(player.year,topic)),expiresAt:cloud.now()+2*3600000};
    await cloud.write(roomPath(code) + '/setup',setup);
    await connect(cloud,code,setup,'host');
  });
});
el('battle-join').addEventListener('submit',event=>{
  event.preventDefault();
  action(event.submitter,async()=>{
    const code=normalizeVillageCode(el('battle-code').value);
    if(!code) throw problem('Masukkan kod bilik 12 aksara.');
    const {cloud,player}=await localPlayer();
    const path=roomPath(code);
    let setup;
    try { setup=await cloud.read(path + '/setup'); }
    catch(error) {
      if(!/permission.denied/i.test(String(error.code||error.message))) throw error;
      await cloud.write(path + '/guest',{...battlePlayer(cloud,player),year:player.year});
      setup=await cloud.read(path + '/setup');
    }
    await connect(cloud,code,setup,setup.host.uid===cloud.user.uid ? 'host' : 'guest');
  });
});
el('battle-copy').addEventListener('click',async()=>{
  if(!match) return;
  const code=displayVillageCode(match.code);
  try { await navigator.clipboard.writeText(code); say('Kod disalin.'); }
  catch { say('Kod bilik · ' + code); }
});
el('battle-next').addEventListener('click',()=>{
  if(!match) return;
  match.round++;
  showMatch(match).catch(error=>say(connectionError(error)));
});
el('battle-back').addEventListener('click',back);
dialog.addEventListener('close',back);
