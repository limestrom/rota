// Links of the customer programme page: the only records that open without signing in.
import {secret,sha} from './accounts.mjs';
import {auditStatement} from './audit.mjs';
const shape=/^[a-f0-9]{64}$/;
export function shareLinks(db,user,origin){
  const {agency}=user,log=(name,action)=>auditStatement(db,agency.id,user,[{area:'Müşteri sayfası',target:name,action,changes:[]}]);
  return {
    async info(group,now=Date.now()){
      const row=await db.prepare('SELECT created_by,created_at,expires_at FROM rota_shares WHERE agency_id=? AND group_id=? AND expires_at>?').bind(agency.id,group,now).first();
      return row?{by:row.created_by,at:row.created_at,until:new Date(row.expires_at).toISOString()}:null;
    },
    // The key is returned once and never stored. The previous link of the group stops working.
    async create(group,name,until,now=Date.now()){
      const token=secret();
      await db.batch([
        db.prepare('DELETE FROM rota_shares WHERE (agency_id=? AND group_id=?) OR expires_at<=?').bind(agency.id,group,now),
        db.prepare('INSERT INTO rota_shares(token_hash,agency_id,group_id,created_by,created_at,expires_at) VALUES(?,?,?,?,?,?)').bind(await sha(token),agency.id,group,user.name,new Date(now).toISOString(),until),
        log(name,'Bağlantı açıldı')
      ]);
      return origin+'/program#'+token;
    },
    close:(group,name)=>db.batch([db.prepare('DELETE FROM rota_shares WHERE agency_id=? AND group_id=?').bind(agency.id,group),log(name,'Bağlantı kapatıldı')])
  };
}
// The agency and the group come from the stored row, never from the request.
export async function readShare(db,token,now=Date.now()){
  if(typeof token!=='string'||!shape.test(token))return null;
  const row=await db.prepare('SELECT s.group_id,a.id,a.name,a.owner_email,a.demo FROM rota_shares s JOIN rota_agencies a ON a.id=s.agency_id WHERE s.token_hash=? AND s.expires_at>?').bind(await sha(token),now).first();
  return row?{group:row.group_id,agency:{id:row.id,name:row.name,owner:row.owner_email,demo:!!row.demo}}:null;
}
