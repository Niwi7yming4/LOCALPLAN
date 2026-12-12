// Temporary, authenticated, QA-only inspection of three named synthetic LPX receipts.
// This route is not part of participant collection. Remove after the audit.
import { list, get } from '@vercel/blob';
import { gunzipSync } from 'node:zlib';
import { timingSafeEqual } from 'node:crypto';

const receipts = ['ddf49133168c6fc7', 'fa58df393ecfe65e', 'ea4f40fbbfc84bb3'];
const MAX_BYTES = 512000;
const validKey = (provided,expected) => {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;
  const a=Buffer.from(provided),b=Buffer.from(expected);
  return a.length===b.length && timingSafeEqual(a,b);
};
function crc32(buffer) {
  let c=0xffffffff;
  for(const x of buffer){ c^=x;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0); }
  return (c^0xffffffff)>>>0;
}
function unpackLPX(bytes) {
  if(bytes.length<17 || bytes.subarray(0,4).toString('ascii')!=='LPX1')throw Error('Not an LPX1 archive');
  const method=bytes[4],raw=method===1?gunzipSync(bytes.subarray(16),{maxOutputLength:2097152}):
    method===2?Buffer.from(bytes.subarray(16).map(x=>x^0xa5)):null;
  if(!raw||raw.length!==bytes.readUInt32LE(8)||crc32(raw)!==bytes.readUInt32LE(12))
    throw Error('LPX integrity validation failed');
  return JSON.parse(raw.toString('utf8'));
}
function concise(file,data){
  const ses=data.session||{},q=data.questionnaire||{},t=data.task||{},es=data.events||[],levels={};
  for(const event of es){const phase=event.phase||'?';levels[phase]=(levels[phase]||0)+1}
  const actions=es.filter(x=>x.kind==='app_action').slice(0,35).map(x=>({
    phase:x.phase,ms:x.t_ms,action:x.action,control:x.control,
    edits:x.edits?.map(y=>({id:y.id,change:y.change,delta:y.delta}))||[],view:x.view
  }));
  const before=data.layout?.task_initial?.state?.units?.find(x=>x.id==='cafe_pickup');
  const after=data.layout?.after?.state?.units?.find(x=>x.id==='cafe_pickup');
  return {
    receipt:receipts.find(x=>file.pathname.includes(x))||null,fileBytes:file.size,createdAt:data.created_at,
    sourceVersion:data.experiment?.product_version||null,generator:data.generator||null,
    session:{nickname:ses.nickname||'',id:ses.id||null,started:ses.started_at||null,completed:ses.completed_at||null,sharing_consent:ses.sharing_consent},
    experiment:{id:data.experiment?.id||null,criteria:data.experiment?.criteria||null},
    tutorial:data.tutorial||null,practice:data.practice||null,task:t,
    questionnaire:{name:q.name,answers:q.answers,score:q.score,feedback:q.optional_feedback||'',itemsCount:q.items?.length},
    events:{count:es.length,byPhase:levels,actions,
      otherKinds:[...new Set(es.filter(x=>x.kind!=='app_action').map(x=>x.kind))]},
    pickup:{before:before?{h:before.h,x:before.x,z:before.z}:null,
      after:after?{h:after.h,x:after.x,z:after.z}:null},
    integrity:'LPX header, length, and CRC32 verified'
  };
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store, max-age=0');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
  if(!validKey(req.headers['x-localplan-qa-review'],process.env.LOCALPLAN_QA_REVIEW_KEY))return res.status(403).json({error:'Forbidden'});
  if(!process.env.BLOB_READ_WRITE_TOKEN)return res.status(503).json({error:'Store unavailable'});
  try{
    const {blobs}=await list({token:process.env.BLOB_READ_WRITE_TOKEN,prefix:'lab/20261212/',limit:100});
    const out=[];
    for(const receipt of receipts){
      const file=blobs.find(b=>b.pathname.endsWith('_'+receipt+'.lpx'));
      if(!file){out.push({receipt,error:'File not found'});continue}
      try{
        const remote=await get(file.pathname,{access:'private',token:process.env.BLOB_READ_WRITE_TOKEN});
        if(!remote||!remote.stream)throw Error('Private blob unreadable');
        const bytes=Buffer.from(await new Response(remote.stream).arrayBuffer());
        if(bytes.length>MAX_BYTES)throw Error('LPX too large');
        out.push(concise(file,unpackLPX(bytes)));
      }catch(e){out.push({receipt,bytes:file.size,error:String(e.message||e)})}
    }
    return res.status(200).json({audit:'2026-12-12 named QA LPX only',count:out.length,records:out});
  }catch(e){return res.status(500).json({error:'Audit failed',detail:String(e.message||e)})}
}
