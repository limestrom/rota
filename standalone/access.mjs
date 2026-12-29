// Cloudflare Access sign-in: verifies the signed Access token on every request. No shared password.
const HOUR=60*60*1000, SKEW=60;
const teamShape=/^[a-z0-9-]+\.cloudflareaccess\.com$/;
const emailShape=/^[a-z0-9.!#$%&'*+/=?^_{}|~-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const bytes=text=>Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=text=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes(text)));
const hex=buffer=>Array.from(new Uint8Array(buffer),x=>x.toString(16).padStart(2,'0')).join('');

export const cleanEmail=value=>{
  const email=typeof value==='string'?value.trim().toLowerCase():'';
  return email.length<=254&&emailShape.test(email)?email:'';
};

// Returns the settings, or null when anything is missing (the site then stays closed).
export function accessSettings(env){
  const team=String(env.ACCESS_TEAM_DOMAIN||'').trim().toLowerCase(),audience=String(env.ACCESS_AUD||'').trim(),owner=cleanEmail(env.ROTA_TEAM_OWNER_EMAIL);
  return teamShape.test(team)&&/^[a-f0-9]{64}$/.test(audience)&&owner?{team,audience,owner}:null;
}

async function download(team){
  const response=await fetch('https://'+team+'/cdn-cgi/access/certs');
  if(!response.ok)throw Error('Access keys unavailable');
  return (await response.json()).keys;
}

export function accessVerifier(loadKeys=download){
  let cache={team:'',keys:[],at:0};
  async function key(team,kid){
    const find=()=>cache.team===team?cache.keys.find(k=>k.kid===kid):undefined;
    const age=Date.now()-cache.at;
    // Unknown key IDs refresh at most once a minute, so bad tokens cannot flood the key endpoint.
    if(cache.team!==team||age>HOUR||!find()&&age>60000)cache={team,keys:await loadKeys(team),at:Date.now()};
    return find();
  }
  // Returns {id,email,name} or null. Throws only when the keys cannot be loaded.
  return async function verify(token,{team,audience}){
    if(typeof token!=='string'||token.length>8192)return null;
    const parts=token.split('.');
    if(parts.length!==3)return null;
    let header,claims,signature;
    try{header=json(parts[0]);claims=json(parts[1]);signature=bytes(parts[2]);}catch{return null;}
    if(header?.alg!=='RS256'||typeof header.kid!=='string')return null;
    const jwk=await key(team,header.kid);
    if(!jwk||jwk.kty!=='RSA')return null;
    const algorithm={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
    const publicKey=await crypto.subtle.importKey('jwk',{kty:'RSA',n:jwk.n,e:jwk.e},algorithm,false,['verify']);
    if(!await crypto.subtle.verify(algorithm,publicKey,signature,new TextEncoder().encode(parts[0]+'.'+parts[1])))return null;
    const now=Date.now()/1000,audiences=[].concat(claims.aud??[]);
    if(claims.iss!=='https://'+team||!audiences.includes(audience))return null;
    if(!Number.isFinite(claims.exp)||claims.exp<=now-SKEW||Number.isFinite(claims.nbf)&&claims.nbf>now+SKEW)return null;
    const email=cleanEmail(claims.email);
    if(!email)return null;
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email));
    const name=typeof claims.name==='string'&&claims.name.trim()?claims.name.trim().slice(0,120):email;
    return {id:'u-'+hex(digest).slice(0,32),email,name};
  };
}
