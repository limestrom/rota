import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,readdirSync} from 'node:fs';import vm from 'node:vm';
const read=f=>readFileSync(new URL('../worker/'+f,import.meta.url),'utf8'),english=JSON.parse(read('english-messages.json'));
// Runs the translator without a browser and returns its translate function.
function load(words,language){
  const none=()=>{},root={nodeType:9},Type=class{};Type.prototype.setCustomValidity=none;
  const window={alert:none,confirm:none,prompt:none},box={window,ROTA_WORDS:words,ROTA_WORDS_LANGUAGE:language,document:{documentElement:root,addEventListener:none},MutationObserver:class{observe(){}},NodeFilter:{},HTMLInputElement:Type,HTMLSelectElement:Type,HTMLTextAreaElement:Type};
  vm.runInNewContext(read('translate.js'),box);return {t:window.rotaTranslate,run:code=>vm.runInNewContext(code,box)};
}
test('İngilizce sözlükte değişen yerlerin sayısı aynıdır ve boş çeviri yoktur',()=>{
  const places=s=>s.split('{}').length;
  for(const [key,value] of Object.entries(english)){assert.ok(value.trim(),key);assert.equal(places(value),places(key),key);}
});
test('çeviri: tam cümle, değişen sayı, tekil, tarih ve çift çeviri',()=>{
  const {t,run}=load(english,'en');
  assert.equal(t(' Gruplar '),' Groups ');assert.equal(t('7 grup'),'7 groups');assert.equal(t('1 grup'),'1 group');
  assert.equal(t('29 Aralık Salı'),'29 December Tuesday');assert.equal(t('22 PAX · %52'),'22 PAX · 52%');
  const once=t('Transferi açılmamış uçuşlar');assert.equal(once,'Flights without a transfer');assert.equal(t(once),once);
  assert.equal(t('Klasik Anadolu'),'Klasik Anadolu');
  assert.equal(run("new Intl.DateTimeFormat('tr-TR',{month:'long',timeZone:'UTC'}).format(0)"),'January');
});
test('menüdeki her adın ve ayar seçeneklerinin İngilizcesi vardır',()=>{
  for(const [,label] of read('navigation.js').matchAll(/label:'([^']+)'/g))assert.ok(english[label],label);
  for(const [,title,detail] of read('device-preferences.js').matchAll(/^ {3}\['\w+','([^']+)','([^']+)'/gm))for(const text of [title,detail])assert.ok(english[text],text);
});
test('stil dosyalarındaki yazıların da İngilizcesi vardır',()=>{
  const {t}=load(english,'en');let count=0;
  for(const file of readdirSync(new URL('../worker/',import.meta.url)).filter(f=>/\.(css|html)$/.test(f)))
    for(const [,word] of read(file).matchAll(/content:\s*["']([^"']*\p{L}{3}[^"']*)["']/gu)){count++;assert.notEqual(t(word),word,file+': '+word);}
  assert.ok(count>10);
});
