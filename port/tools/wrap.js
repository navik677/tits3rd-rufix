// Pixel-width based re-wrapping of game text (bytes). Widths come from the patched VFNT font.
const CELL=14,GAP=0,SPACE=CELL,WIDE=2*CELL; // the game uses a fixed advance per (half-width) char
const glyphW=()=>CELL;
// split into atoms {b:Buffer, w:px, sp:bool, nl:bool}; '#nnX', 07 xx, 1f lo hi are atomic and (except items) zero-width
function atoms(buf){
  const out=[];let i=0;
  while(i<buf.length){const c=buf[i];let n=1,w=0,sp=false,nl=false;
    if(c===0x23){const m=/^#\d*[A-Za-z]/.exec(buf.toString('latin1',i,i+16));if(m)n=m[0].length;else w=glyphW(c)+GAP}
    else if(c===7)n=2;
    else if(c===0x1f){n=3;w=180}
    else if(c===1)nl=true;
    else if(c===0x20){sp=true;w=SPACE}
    else if(c<0x20)w=0;
    else if((c>=0x81&&c<=0x9f)||(c>=0xe0&&c<=0xfc)){n=2;w=WIDE;if(c===0x81&&buf[i+1]===0x40)sp=true}
    else w=glyphW(c)+GAP;
    out.push({b:buf.subarray(i,i+n),w,sp,nl});i+=n;}
  return out;
}
const width=buf=>atoms(buf).reduce((s,a)=>s+a.w,0);
function lines(buf){const out=[];let s=0;for(const a of atoms(buf))void a;let i=0;const at=atoms(buf);let cur=[];for(const a of at){if(a.nl){out.push(Buffer.concat(cur));cur=[]}else cur.push(a.b)}out.push(Buffer.concat(cur));return out}
// Greedy wrap of one paragraph into lines not wider than limit
function wrapPara(buf,limit){
  const at=atoms(buf);const words=[];let w=[],ww=0,pend=0,first=true;
  const out=[];let line=[],lw=0;
  const flush=()=>{if(!w.length)return;
    if(line.length&&lw+pend+ww>limit){out.push(Buffer.concat(line));line=[];lw=0;pend=0}
    if(line.length&&pend){line.push(Buffer.from(' '));lw+=SPACE}
    line.push(...w);lw+=ww;w=[];ww=0;pend=0};
  for(const a of at){if(a.sp||a.nl){if(!w.length&&!line.length){if(a.sp){line.push(a.b);lw+=a.w}}else{flush();pend=SPACE}}else{w.push(a.b);ww+=a.w}}
  flush();if(line.length)out.push(Buffer.concat(line));
  return out;
}
const join=ls=>Buffer.concat(ls.flatMap((l,i)=>i?[Buffer.from([1]),l]:[l]));
// text: bytes of one page without terminator. Returns {buf,lines,max}
function fit(text,limit,maxLines){
  const ls=lines(text);
  if(ls.every(l=>width(l)<=limit))return{buf:text,lines:ls.length,changed:false};
  // long multi-line layouts (letters, lists): wrap each line separately, otherwise reflow the whole page
  const para=ls.length>4?ls.flatMap(l=>{const r=wrapPara(l,limit);return r.length?r:[l]}):wrapPara(text,limit);
  // balance: shrink the limit while the number of lines stays the same
  let best=para;
  if(ls.length<=4)for(let L=limit-10;L>limit*0.6;L-=10){const r=wrapPara(text,L);if(r.length>para.length||r.some(l=>width(l)>limit))break;best=r}
  return{buf:join(best),lines:best.length,changed:true};
}
module.exports={atoms,width,lines,wrapPara,fit,join};
