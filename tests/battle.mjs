import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const emulator = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
if (!emulator) {
  console.log('Tetapkan FIREBASE_DATABASE_EMULATOR_HOST untuk menguji peraturan Battle.');
  process.exit(0);
}
assert.match(emulator,/^(?:localhost|127\.0\.0\.1):\d+$/);
const namespace='demo-battle-' + Date.now();
const ruleFile=new URL('../mathbina-battle-rules.json',import.meta.url);
const rules={rules:JSON.parse(await readFile(ruleFile,'utf8'))};
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
const token=(uid,provider='anonymous')=>{
  const time=Math.floor(Date.now()/1000);
  return encode({alg:'none',typ:'JWT'})+'.'+encode({
    aud:'demo-battle',iss:'https://securetoken.google.com/demo-battle',iat:time,exp:time+3600,
    sub:uid,user_id:uid,auth_time:time,firebase:{sign_in_provider:provider}
  })+'.';
};
const host=token('host');
const guest=token('guest');
const outsider=token('outsider');
let checked=0;
async function check(label,method,path,auth,data,allowed) {
  const url=new URL('http://'+emulator+'/'+path+'.json');
  url.searchParams.set('ns',namespace);
  if (auth && auth!=='owner') url.searchParams.set('auth',auth);
  const response=await fetch(url,{method,headers:{
    'Content-Type':'application/json',...(auth==='owner'?{Authorization:'Bearer owner'}:{})
  },body:data===undefined?undefined:JSON.stringify(data)});
  const result=await response.json();
  assert.equal(response.ok,allowed,label+' · '+response.status+' '+JSON.stringify(result));
  checked++;
  return result;
}

await check('Peraturan Battle boleh dipasang','PUT','.settings/rules','owner',rules,true);
const room='mathbinaBattles/ABCDEFGHJKLM';
const setup={host:{uid:'host',alias:'Aina',avatar:'builder'},year:2,topic:'numbers',
  questions:JSON.stringify(Array.from({length:5},(_,i)=>({q:'Soalan '+i,opts:['1','2','3'],ans:1}))),
  expiresAt:Date.now()+7200000};
const join={uid:'guest',alias:'Badrul',avatar:'robot',year:2};
const turn=(side,i,answer,progress=i+1)=>({
  [room+'/answers/'+side+'/'+i]:answer,[room+'/progress/'+side]:progress
});
await check('Kod awam tidak boleh disenaraikan','GET','mathbinaBattles',host,undefined,false);
await check('Akaun Google bukan sesi pemain Battle','PUT',room+'/setup',token('host','google.com'),setup,false);
await check('Pemain mencipta bilik','PUT',room+'/setup',host,setup,true);
await check('Tetapan tidak boleh diubah','PUT',room+'/setup',host,setup,false);
await check('Orang luar tidak boleh baca soalan','GET',room+'/setup',outsider,undefined,false);
await check('Tuan rumah tidak boleh ambil slot kedua','PUT',room+'/guest',host,{...join,uid:'host'},false);
await check('Tahun mesti sepadan','PUT',room+'/guest',guest,{...join,year:1},false);
await check('Belum boleh menjawab jika tiada lawan','PATCH','',host,turn('host',0,1),false);
await check('Rakan menyertai bilik melalui kod','PUT',room+'/guest',guest,join,true);
await check('Pemain kedua boleh baca soalan','GET',room+'/setup',guest,undefined,true);
await check('Pemain ketiga ditolak','PUT',room+'/guest',outsider,{...join,uid:'outsider'},false);
await check('Pemain tidak boleh mengubah slot lawan','PATCH','',guest,turn('host',0,1),false);
await check('Jawapan dan kemajuan mesti ditulis bersama','PUT',room+'/answers/host/0',host,1,false);
await check('Kemajuan tidak boleh dilompat','PATCH','',host,turn('host',0,1,2),false);
await check('Hos menghantar pilihan pertama','PATCH','',host,turn('host',0,1),true);
await check('Lawan belum boleh baca pilihan hos','GET',room+'/answers/host/0',guest,undefined,false);
await check('Hos tidak boleh ubah jawapan','PUT',room+'/answers/host/0',host,0,false);
await check('Jawapan di luar pilihan ditolak','PATCH','',guest,turn('guest',0,3),false);
await check('Murid kedua menghantar pilihan','PATCH','',guest,turn('guest',0,2),true);
assert.equal(await check('Pilihan hos tersedia selepas kedua-dua pemain menjawab','GET',room+'/answers/host/0',guest,undefined,true),1);
assert.equal(await check('Hos boleh semak pilihan lawan','GET',room+'/answers/guest/0',host,undefined,true),2);
await check('Orang luar masih tidak boleh baca jawapan','GET',room+'/answers/host/0',outsider,undefined,false);
for(let i=1;i<5;i++) {
  await check('Hos menjawab pusingan '+(i+1),'PATCH','',host,turn('host',i,i%3),true);
  await check('Rakan menjawab pusingan '+(i+1),'PATCH','',guest,turn('guest',i,1),true);
}
await check('Maksimum lima pusingan','PATCH','',guest,turn('guest',5,1),false);
await check('Bilik tamat tempoh','PUT',room+'/setup/expiresAt','owner',Date.now()-1000,true);
await check('Bilik luput tidak boleh dibaca semula','GET',room+'/setup',host,undefined,false);
console.log(checked+' semakan akses dan pusingan Battle lulus.');
