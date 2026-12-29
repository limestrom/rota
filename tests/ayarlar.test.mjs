// Settings: the account section appears only where Rota has its own sign-in, and no guide can open Settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {open} from './yardim.mjs';
const read=name=>readFileSync(new URL('../worker/'+name,import.meta.url),'utf8');

test('ayarlar: hesap bölümü ve menü paneller ile eşleşir',async()=>{
  const s=await open(['bir'],{demo:true}),html=await (await s.call('bir','/ayarlar')).text();
  const views=[...html.matchAll(/data-rs-view="(\w+)" aria-controls="(\w+)"/g)];
  assert.equal(views.length,12);
  for(const [,view,id] of views)assert.match(html,new RegExp('id="'+id+'"[^>]*data-rs-view-panel="'+view+'"'));
  assert.match(html,/data-rs-account>/);assert.match(html,/id="acPassForm"/);
  assert.doesNotMatch(read('ui.html'),/data-rs-account>/);
});

test('dil kendi bölümünde, ay seçimi sitenin kendi panelinde, üst bar her sayfada aynı',()=>{
  const prefs=read('device-preferences.js'),home=read('reference-dashboard.html'),css=read('design-system.css');
  assert.match(prefs,/id:'language'[^\n]*\n\s*\['interfaceLanguage'/);
  assert.match(home,/id="rdMonthPanel"/);assert.doesNotMatch(home,/type="month"/);
  const homeRules=css.slice(css.indexOf('&:has([data-rota-active=home]) {'),css.indexOf('& .rd-hero { display:none; }'));
  assert.doesNotMatch(homeRules,/brand-island/);
});
