/* LOCALPLAN Lab 1.0 — portable, unencrypted LPX archive.
 * Header: 4-byte 'LPX1', 1-byte method (1=gzip, 2=xor-A5), 3 reserved bytes,
 * 4-byte little-endian uncompressed byte count, 4-byte CRC32, payload bytes.
 * XOR is a display-obfuscation fallback, NOT encryption. No private data protection is claimed.
 */
(function (root) {
  'use strict';
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8',{ fatal:true });
  function crc32(bytes) {
    let c=0xffffffff;
    for(const b of bytes){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}
    return (c^0xffffffff)>>>0;
  }
  async function gzip(bytes){
    const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function gunzip(bytes){
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function encode(data){
    const source=encoder.encode(JSON.stringify(data));
    if(source.length>20*1024*1024)throw new Error('資料太大，超過 20 MB。');
    let method=2, payload=source.map(x=>x^0xa5);
    if(typeof CompressionStream!=='undefined'){
      try{payload=await gzip(source);method=1;}catch(_){/* fallback: display-only obfuscation */}
    }
    const out=new Uint8Array(16+payload.length);out.set([76,80,88,49,method,0,0,0]);
    const view=new DataView(out.buffer);view.setUint32(8,source.length,true);view.setUint32(12,crc32(source),true);out.set(payload,16);
    return new Blob([out],{type:'application/octet-stream'});
  }
  async function decode(bytesOrBlob){
    const bytes=bytesOrBlob instanceof Blob?new Uint8Array(await bytesOrBlob.arrayBuffer()):new Uint8Array(bytesOrBlob);
    if(bytes.length<17||String.fromCharCode(...bytes.slice(0,4))!=='LPX1')throw new Error('不是有效的 LPX v1 檔案。');
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),method=bytes[4],size=view.getUint32(8,true),expected=view.getUint32(12,true);
    if(size>20*1024*1024)throw new Error('檔案宣告的解碼長度超過 20 MB。');
    const payload=bytes.slice(16);
    let raw;
    if(method===1){if(typeof DecompressionStream==='undefined')throw new Error('目前瀏覽器不支援解壓縮，請改用最新版 Chrome 或 Edge。');raw=await gunzip(payload);}
    else if(method===2)raw=payload.map(x=>x^0xa5);
    else throw new Error('不支援的 LPX 壓縮方式。');
    if(raw.length!==size||crc32(raw)!==expected)throw new Error('資料不完整或檔案已損壞（CRC 不符）。');
    const result=JSON.parse(decoder.decode(raw));
    if(!result||result.schema!=='LOCALPLAN-LPX/1'||!result.session?.id)throw new Error('不支援的實驗資料結構。');
    return result;
  }
  function fileName(date){
    const d=date||new Date(),pad=x=>String(x).padStart(2,'0');
    return '實驗_'+d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'_'+pad(d.getHours())+pad(d.getMinutes())+pad(d.getSeconds())+'.lpx';
  }
  root.LPXCodec={encode,decode,fileName,crc32};
})(window);
