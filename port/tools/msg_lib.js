// Vita .mbin: u32 count, then count x (u32 kind, u32 offset); offsets relative to data start = 4+8*count.
// Entry: 00, u16 chr, [kind 2: name 00], text ... 02 00.   kind 1 = ChrTalk, 2 = NpcTalk (with name), 3 = AnonymousTalk
function parseMbin(buf){
  const n=buf.readUInt32LE(0);const hdr=4+8*n;const offs=[],kinds=[];
  for(let i=0;i<n;i++){kinds.push(buf.readUInt32LE(4+i*8));offs.push(buf.readUInt32LE(8+i*8));}
  const ents=[];for(let i=0;i<n;i++){const s=hdr+offs[i],e=i+1<n?hdr+offs[i+1]:buf.length;ents.push(buf.subarray(s,e));}
  return {n,kinds,ents};
}
function buildMbin(kinds,ents){
  const n=ents.length;const hdr=4+8*n;let off=0;const h=Buffer.alloc(hdr);h.writeUInt32LE(n,0);
  ents.forEach((e,i)=>{h.writeUInt32LE(kinds[i],4+i*8);h.writeUInt32LE(off,8+i*8);off+=e.length});
  return Buffer.concat([h,...ents]);
}
const codeLen=(b,i)=>{ // length of the control code at i, 0 = printable text
  const c=b[i];
  if(c===7)return 2; if(c===0x1f)return 3;
  if(c===0x23){const m=/^#-?\d*[A-Za-z]/.exec(b.toString('latin1',i,i+16));return m?m[0].length:0}
  return c<0x20?1:0;
};
// entry bytes -> {head,name,chr,text,tail}; text includes the final 02
function parseEntry(e,kind){
  let p=3,name=null;
  if(kind===2){const z=e.indexOf(0,3);name=e.subarray(3,z);p=z+1}
  let z=p;while(z<e.length&&e[z]!==0){const l=codeLen(e,z);z+=l||((e[z]>=0x81&&e[z]<=0x9f)||e[z]>=0xe0?2:1)}
  return {head:e.subarray(0,3),chr:e.readUInt16LE(1),name,text:e.subarray(p,z),tail:e.subarray(z)};
}
// split text into chunks ending with 02 (key wait); each {lead,pre,body}: lead = 03/01 separators, pre = codes, body = text + final 02
// sjis: text is SJIS (skip trail bytes)
function chunks(t,sjis){
  const out=[];let s=0,i=0;
  while(i<t.length){const l=codeLen(t,i);const step=l||(sjis&&((t[i]>=0x81&&t[i]<=0x9f)||t[i]>=0xe0)?2:1);
    if(t[i]===2){out.push(t.subarray(s,i+1));s=i+1}
    i+=step}
  if(s<t.length)out.push(t.subarray(s));
  return out.map(c=>{let a=0;while(c[a]===3||(c[a]===1&&a<2))a++;
    let p=a;for(;;){const l=p<c.length?codeLen(c,p):0;if(!l||c[p]===1||c[p]===2||c[p]===0x1f)break;
      if(c[p]===0x23&&c[p+l-1]===0x49)break; // #nnI icon is content
      p+=l}
    return {lead:c.subarray(0,a),pre:c.subarray(a,p),body:c.subarray(p)}});
}
const plain=b=>{const o=[];for(let i=0;i<b.length;){const l=codeLen(b,i);if(l){if(b[i]===1)o.push(0x20);i+=l}else o.push(b[i++])}return Buffer.from(o)};
module.exports={parseMbin,buildMbin,parseEntry,chunks,plain,codeLen};
