/* Leitor mínimo de .xlsx (Excel moderno), sem dependências: um .xlsx é um ZIP com XML.
   Usa DecompressionStream e DOMParser do navegador. Lê valores (inclusive o último valor calculado de fórmulas);
   não lê o formato antigo .xls. Tudo acontece no navegador. */
(function(root){
'use strict';
const MAX_ENTRY=120*1024*1024;   // limite por arquivo interno, contra ZIP malicioso
const dec=new TextDecoder('utf-8');

async function inflate(bytes){
 const rs=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
 const reader=rs.getReader(),chunks=[];let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_ENTRY){await reader.cancel();throw Error('A planilha é grande demais para ser lida. Exporte como CSV.');}chunks.push(value);}
 const out=new Uint8Array(size);let o=0;for(const c of chunks){out.set(c,o);o+=c.length;}return out;
}
function zipEntries(buf){
 const v=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);let eocd=-1;
 for(let i=buf.length-22;i>=Math.max(0,buf.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){eocd=i;break;}
 if(eocd<0)throw Error('Este arquivo não parece ser uma planilha .xlsx válida.');
 const count=v.getUint16(eocd+10,true);let p=v.getUint32(eocd+16,true);const map=new Map();
 for(let n=0;n<count;n++){
  if(p+46>buf.length||v.getUint32(p,true)!==0x02014b50)throw Error('Planilha .xlsx corrompida.');
  const method=v.getUint16(p+10,true),csize=v.getUint32(p+20,true),nlen=v.getUint16(p+28,true),elen=v.getUint16(p+30,true),clen=v.getUint16(p+32,true),off=v.getUint32(p+42,true);
  map.set(dec.decode(buf.subarray(p+46,p+46+nlen)),{method,csize,off});p+=46+nlen+elen+clen;
 }
 return map;
}
async function entryText(buf,entries,name){
 const e=entries.get(name);if(!e)return null;const v=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);
 if(v.getUint32(e.off,true)!==0x04034b50)throw Error('Planilha .xlsx corrompida.');
 const start=e.off+30+v.getUint16(e.off+26,true)+v.getUint16(e.off+28,true),raw=buf.subarray(start,start+e.csize);
 if(e.method===0)return dec.decode(raw);if(e.method!==8)throw Error('Compressão da planilha não suportada. Salve novamente como .xlsx ou exporte como CSV.');
 return dec.decode(await inflate(raw));
}
const xml=text=>{const d=new DOMParser().parseFromString(text,'application/xml');if(d.getElementsByTagName('parsererror').length)throw Error('Planilha .xlsx corrompida.');return d;};
const tags=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
const colIndex=ref=>{let n=0;const m=/^[A-Z]+/i.exec(ref);if(!m)return -1;for(const ch of m[0].toUpperCase())n=n*26+ch.charCodeAt(0)-64;return n-1;};
const textOf=si=>tags(si,'t').filter(t=>!t.parentNode||t.parentNode.localName!=='rPh').map(t=>t.textContent).join('');

function sheetRows(doc,shared){
 const rows=[];let auto=0;
 for(const row of tags(doc,'row')){
  const r=row.getAttribute('r')?Number(row.getAttribute('r'))-1:auto;auto=r+1;const cells=[];
  for(const c of tags(row,'c')){
   const ref=c.getAttribute('r'),at=ref?colIndex(ref):cells.length,t=c.getAttribute('t');let val='';
   if(t==='inlineStr')val=textOf(c);
   else{const vEl=tags(c,'v')[0];const raw=vEl?vEl.textContent:'';
    if(t==='s')val=shared[Number(raw)]??'';else if(t==='b'||t==='e')val='';else val=raw;}
   cells[at]=String(val).trim();
  }
  rows[r]=Array.from(cells,v=>v??'');
 }
 return Array.from(rows,r=>r||[]).filter(r=>r.some(v=>v!==''));
}
/* Resultado: {sheets:[{name,rows:string[][]}]} */
async function read(arrayBuffer){
 const buf=new Uint8Array(arrayBuffer),entries=zipEntries(buf);
 const wbText=await entryText(buf,entries,'xl/workbook.xml');if(!wbText)throw Error('Este arquivo não parece ser uma planilha .xlsx válida.');
 const wb=xml(wbText),relsText=await entryText(buf,entries,'xl/_rels/workbook.xml.rels'),rels=new Map();
 if(relsText)for(const r of tags(xml(relsText),'Relationship'))rels.set(r.getAttribute('Id'),r.getAttribute('Target'));
 const ssText=await entryText(buf,entries,'xl/sharedStrings.xml'),shared=ssText?tags(xml(ssText),'si').map(textOf):[];
 const sheets=[];let i=0;
 for(const s of tags(wb,'sheet')){
  i++;const id=s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||s.getAttribute('r:id');
  let target=rels.get(id)||`worksheets/sheet${i}.xml`;target=target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,'');
  const text=await entryText(buf,entries,target);if(!text)continue;   // folhas de gráfico e afins
  sheets.push({name:s.getAttribute('name')||`Aba ${i}`,rows:sheetRows(xml(text),shared)});
 }
 if(!sheets.length)throw Error('A planilha não tem nenhuma aba com dados.');
 return {sheets};
}
root.CheetahXlsx={read};
})(window);
