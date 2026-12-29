// Cloudflare reports 1970 while a module loads; example dates must be computed per request.
import test from 'node:test';
import assert from 'node:assert/strict';
import {bucket} from '../standalone/storage.mjs';
test('örnek grupların tarihi modül yüklenme saatine bağlı değildir',async t=>{
  t.mock.timers.enable({apis:['Date'],now:0});
  const {run}=await import('../standalone/runtime.mjs');
  t.mock.timers.reset();
  const store=bucket(async()=>null),near=day=>Math.abs(Date.parse(day)-Date.now())<15*86400000;
  const get=async path=>(await run(new Request('http://127.0.0.1'+path),store)).json();
  assert.ok(near((await get('/api/state')).groups[0].arrival));
  assert.ok(near((await get('/api/monthly-program')).groups[0].start));
});
