// Arayüz kuralları: tek tasarım sistemi kuralını kaynak dosyalarda denetler.
// Eşikler yükseltilmez, dosya listesi daraltılmaz.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,existsSync} from 'node:fs';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const TOKENS='worker/tokens.css';
function withoutPrint(css){
  for(let i;(i=css.search(/@media print\s*\{/))>=0;){let depth=0,j=css.indexOf('{',i);for(;j<css.length;j++){if(css[j]==='{')depth++;if(css[j]==='}'&&--depth===0)break;}css=css.slice(0,i)+css.slice(j+1);}
  return css;
}
const files=[...readdirSync(new URL('worker/',root)).filter(f=>/\.(css|html)$/.test(f)).map(f=>'worker/'+f)].filter(f=>f!==TOKENS);
const sheets=files.map(file=>{const raw=read(file);return {file,css:withoutPrint((file.endsWith('.html')?[...raw.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m=>m[1]).join('\n'):raw).replace(/\/\*[\s\S]*?\*\//g,''))};});
const count=(pattern,ok=()=>false)=>{const hits=[];for(const {file,css} of sheets){const n=[...css.matchAll(pattern)].filter(m=>!ok(m)).length;if(n)hits.push([file,n]);}hits.sort((a,b)=>b[1]-a[1]);return {total:hits.reduce((n,x)=>n+x[1],0),text:hits.map(x=>x.join(': ')).join('\n')};};
const none=r=>assert.equal(r.total,0,r.total+' ihlal\n'+r.text);

test('A1 renkler yalnız worker/tokens.css içinde tanımlanır',()=>none(count(/#[0-9a-f]{3,8}\b(?=[^{}]*[;}])|\brgba?\(|\bhsla?\(/gi)));
test('A2 yazı boyutu yalnız --fs-* değişkenlerinden gelir',()=>none(count(/font-size\s*:\s*([^;}]+)/gi,m=>/^(var\(--fs-[\w-]+\)|inherit)(\s*!important)?$/.test(m[1].trim()))));
test('A3 köşe yuvarlaklığı yalnız --r-* değişkenlerinden gelir',()=>none(count(/border-radius\s*:\s*([^;}]+)/gi,m=>m[1].replace('!important','').trim().split(/\s+/).every(v=>/^(var\(--r-[\w-]+\)|0|50%|inherit)$/.test(v)))));
test('A4 yalnız 480, 768, 1024 ve 1280 px kırılma noktaları kullanılır',()=>none(count(/\((?:max|min)-width\s*:\s*([\d.]+)px\)/gi,m=>[480,768,1024,1280,479,767,1023,1279,481,769,1025,1281].includes(+m[1]))));
test('A5 !important en fazla 10 yerde kalır',()=>{const r=count(/!important/g);assert.ok(r.total<=10,r.total+' adet\n'+r.text);});
test('A6 HTML istek anında renk için yeniden yazılmaz',()=>{assert.doesNotMatch(read('worker/unified-ui.js'),/Math\.max\(r,g,b\)|Math\.min\(r,g,b\)/);});
test('A7 açık ve koyu tema aynı değişkenleri tanımlar ve metinler okunur',()=>{
  assert.ok(existsSync(new URL(TOKENS,root)),TOKENS+' yok');
  const css=read(TOKENS).replace(/\/\*[\s\S]*?\*\//g,''),block=re=>Object.fromEntries([...(css.match(re)?.[1]||'').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(m=>[m[1],m[2].trim()]));
  const light=block(/:root\s*\{([^}]*)\}/),dark=block(/\[data-theme="dark"\]\s*\{([^}]*)\}/);
  const lum=hex=>{const v=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(x=>x<=.03928?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2];};
  for(const [name,theme] of [['açık',light],['koyu',dark]])for(const text of ['--text-1','--text-2','--text-3','--accent','--blue','--red','--emerald','--amber'])for(const bg of ['--bg-page','--bg-card','--bg-card-soft']){
    assert.match(theme[text]||'',/^#[0-9a-f]{6}$/i,name+' '+text);assert.match(theme[bg]||'',/^#[0-9a-f]{6}$/i,name+' '+bg);
    const a=lum(theme[text]),b=lum(theme[bg]),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    assert.ok(ratio>=4.5,`${name} tema ${text} / ${bg}: ${ratio.toFixed(2)}, en az 4.5 olmalı`);
  }
  const colour=o=>Object.keys(o).filter(k=>/#|rgba?\(/.test(o[k])).sort();assert.deepEqual(colour(dark),colour(light));
});
