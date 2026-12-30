import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {open} from './yardim.mjs';
const read=name=>readFileSync(new URL('../worker/'+name,import.meta.url),'utf8');

test('a saved group opens locked and every field sits inside the lock',()=>{
  const page=read('groups.html'),form=page.slice(page.indexOf('<section id="formPage"')<0?page.indexOf('id="formPage"'):page.indexOf('<section id="formPage"'),page.indexOf('<datalist id="agencies"'));
  const outside=form.replace(/<fieldset[^>]*data-ge-lock>[\s\S]*?<\/fieldset>/g,'');
  assert.equal((form.match(/data-ge-lock/g)||[]).length,3);
  assert.doesNotMatch(outside,/<(?:input|select|textarea)\b/);
  assert.match(outside,/id="editGroup"/);assert.match(outside,/id="profitExcel"/);
  const code=read('group-form-ui.js');
  const start=(path,query='')=>new Function('location','gwParams','return '+code.match(/let geView=(.*);/)[1])({pathname:path},new URLSearchParams(query));
  assert.equal(start('/gruplar/7'),true);assert.equal(start('/gruplar/7','duzenle=1'),false);assert.equal(start('/gruplar/yeni'),false);
});

test('list rows link to the group; a monthly programme row keeps its own window',()=>{
  const code=read('groups-workspace.js');
  assert.match(code,/<a class="gw-open" href="\/gruplar\/'\+Number\(g\.id\)/);
  assert.match(code,/g\.programOnly\?'<button class="gw-open"/);
  assert.doesNotMatch(code,/id="gwPrep"/);assert.match(read('group-form-ui.js'),/id="gwPrep"/);
});

test('preparation is saved from the group page and missing items link there',async()=>{
  const s=await open(['bir'],{demo:true}),list=await s.json('bir','/api/groups'),g=list.groups[0];
  const saved=await s.json('bir','/api/groups/'+g.id+'/preparation','PUT',{revision:list.revision,vehicle:'34 TEST 01',checks:[true,true,false,true]});
  assert.equal(saved.group.vehicle,'34 TEST 01');assert.deepEqual(saved.group.checks.slice(0,4),[true,true,false,true]);assert.ok(saved.revision);
  const check=JSON.stringify(await s.json('bir','/api/check'));
  assert.match(check,/\/gruplar\/\d+\?plan=prep/);assert.doesNotMatch(check,/&grup=/);
});

test('guides are kept under contracts with phone, badge and languages',async()=>{
  const s=await open(['bir']),{revision}=await s.json('bir','/api/contracts'),item={kind:'guide',name:'Ayşe Örnek',phone:'+90 000',licence:'TR-1',languages:['İngilizce','İspanyolca','İngilizce'],status:'Aktif'};
  let r=await s.json('bir','/api/contracts','POST',{revision,item});assert.equal(r.status,200);
  const saved=r.items.at(-1);assert.deepEqual(saved.languages,['İngilizce','İspanyolca']);assert.equal(saved.licence,'TR-1');assert.equal('price' in saved,false);
  assert.equal((await s.json('bir','/api/contracts','POST',{revision:r.revision,item:{...item,name:'AYŞE  örnek'}})).status,409);
  for(const bad of [{name:''},{name:'A, B'},{languages:'tr'},{languages:[1]}])assert.equal((await s.json('bir','/api/contracts','POST',{revision:r.revision,item:{...item,name:'Başka Kişi',...bad}})).status,400,JSON.stringify(bad));
  const gone=await s.json('bir','/api/contracts','DELETE',{revision:r.revision,id:saved.id});assert.equal(gone.items.at(-1).archived,true);
  r=await s.json('bir','/api/contracts','POST',{revision:gone.revision,item});assert.equal(r.status,200);
  assert.equal((await s.json('bir','/api/contracts','PUT',{revision:r.revision,id:saved.id,restore:true,item:saved})).status,409);
  await s.member('guide',[],'rehber');assert.equal((await s.call('rehber','/api/contracts')).status,403);
});

test('a group has a language and people in charge come from the office accounts',async()=>{
  const s=await open(['bir','iki']);await s.member('operator',[],'operasyon');await s.member('guide',[],'rehber');
  const g=await s.add('bir','DIL-1',{language:'İspanyolca',responsible:'operasyon'});assert.equal(g.language,'İspanyolca');
  assert.deepEqual((await s.json('bir','/api/groups')).people,['operasyon','Yönetici bir']);
  assert.deepEqual((await s.json('iki','/api/groups')).people,['Yönetici iki']);
  assert.equal((await s.edit('bir',g.id,{language:'Bilinmeyen dil'})).group.language,'');
  assert.equal((await s.edit('bir',g.id,{language:'Almanca'})).group.language,'Almanca');
  const {revision}=await s.json('bir','/api/groups'),copy=await s.json('bir','/api/groups','POST',{revision,copyFrom:g.id,group:{name:'DIL-2',arrival:g.arrival.replace(/^\d+/,y=>+y+1)}});
  assert.equal(copy.group.language,'Almanca');assert.equal(copy.group.responsible,'operasyon');
});
