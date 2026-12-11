// LOCALPLAN Lab — consent-only collection into PRIVATE Vercel Blob.
// No participant read/list endpoint is provided. Full text is not echoed back.
import { put } from '@vercel/blob';
import { gunzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';

const MAX_UPLOAD = 512 * 1024;
const MAX_UNPACKED = 2 * 1024 * 1024;
const response = (res, status, message, extra = {}) => res.status(status).json({ ok: status === 200, message, ...extra });
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let j=0;j<8;j++) c=(c>>>1)^((c&1)?0xedb88320:0);
  }
  return (c^0xffffffff)>>>0;
}
async function getBody(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  if (req.body instanceof Uint8Array) return Buffer.from(req.body);
  if (typeof req.body === 'string') return Buffer.from(req.body, 'binary');
  const chunks=[];let size=0;
  for await (const chunk of req) {
    size+=chunk.length;
    if(size>MAX_UPLOAD) throw new Error('檔案過大');
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}
function inspectLpx(bytes) {
  if(bytes.length<17||bytes.toString('ascii',0,4)!=='LPX1') throw new Error('不是有效的 LPX 檔案');
  const declaredSize=bytes.readUInt32LE(8), checksum=bytes.readUInt32LE(12);
  if(declaredSize>MAX_UNPACKED) throw new Error('解碼資料超過上限');
  const method=bytes[4], data=bytes.subarray(16);
  const raw=method===1?gunzipSync(data,{maxOutputLength:MAX_UNPACKED}):
    method===2?Buffer.from(data.map(b=>b^0xa5)):(()=>{throw new Error('LPX 編碼方式無效');})();
  if(raw.length!==declaredSize||crc32(raw)!==checksum)throw new Error('LPX 資料不完整');
  const parsed=JSON.parse(raw.toString('utf8'));
  if(parsed?.schema!=='LOCALPLAN-LPX/1'||parsed.session?.sharing_consent!==true)throw new Error('缺少受試者同意資料');
  if(!Array.isArray(parsed.questionnaire?.answers)||parsed.questionnaire.answers.length!==10||parsed.questionnaire.answers.some(x=>!Number.isInteger(x)||x<1||x>5))throw new Error('SUS 問卷內容不完整');
  if(!Array.isArray(parsed.events)||parsed.events.length>20000)throw new Error('操作事件數量異常');
  if(!['success','abandoned'].includes(parsed.task?.outcome))throw new Error('任務結果無效');
  return parsed;
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return response(res,405,'僅接受 POST');
  if(process.env.LOCALPLAN_LAB_SUBMIT_ENABLED!=='1'||!process.env.BLOB_READ_WRITE_TOKEN)return response(res,503,'線上收件尚未啟用');
  // Browsers must submit only from this project's own origin. This is not a complete anti-spam measure.
  const origin=req.headers.origin;
  if(origin) {
    try{
      const requestHost=String(req.headers['x-forwarded-host']||req.headers.host||'');
      if(new URL(origin).host!==requestHost)return response(res,403,'不接受跨網站的實驗提交');
    }catch(_){return response(res,403,'來源無效');}
  }
  if(!String(req.headers['content-type']||'').startsWith('application/octet-stream'))return response(res,415,'請使用 LPX 二進位格式');
  if(Number(req.headers['content-length']||0)>MAX_UPLOAD)return response(res,413,'實驗紀錄超過大小限制');
  try{
    const body=await getBody(req);
    if(body.byteLength>MAX_UPLOAD)return response(res,413,'實驗紀錄過大');
    inspectLpx(body);
    const date=new Date(),yyyymmdd=date.toISOString().slice(0,10).replaceAll('-','');
    const receipt=randomBytes(8).toString('hex');
    let clientName='';
    try{clientName=decodeURIComponent(String(req.headers['x-lpx-name']||''));}catch(_){/* no filename */}
    const safeName=/^實驗_\d{8}_\d{6}\.lpx$/.test(clientName)?clientName:`實驗_${yyyymmdd}_${date.toISOString().slice(11,19).replaceAll(':','')}.lpx`;
    await put(`lab/${yyyymmdd}/${safeName.slice(0,-4)}_${receipt}.lpx`,body,{access:'private',contentType:'application/octet-stream',addRandomSuffix:false});
    return response(res,200,'收件成功',{receipt});
  }catch(e){
    // Avoid exposing internal credentials, blob URLs or stack traces.
    const isValidation=/LPX|SUS|操作事件|任務結果|檔案|問卷|解碼|同意|JSON/.test(String(e?.message||''));
    return response(res,isValidation?400:500,isValidation?String(e.message):'收件失敗，請使用 LPX 備援下載');
  }
}
