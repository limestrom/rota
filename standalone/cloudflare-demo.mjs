// Cloudflare entry of the public try-out. The hourly schedule removes copies older than a day.
import {demo,cleaning} from './demo.mjs';
export default {
  fetch:(request,env)=>env.DB?demo(request,env.DB,{address:request.headers.get('CF-Connecting-IP')||'bilinmiyor'}):new Response('Rota demo kurulumu tamamlanmadı.',{status:503}),
  scheduled:async(_event,env)=>{await env.DB.batch(cleaning(env.DB));}
};
