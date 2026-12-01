// Books t_book01..16: the Russian text of the PC version re-flowed into Vita pages (12 lines of 50 cells + page number).
// Pictures, the indent around them and the place of their captions stay on the page/line where the Vita version has them.
// Usage: node conv_books.js <out text dir>
const fs=require('fs');const {conv}=require('./conv_msg.js'),{map}=require('./dec.js'),{toSjis}=require('./sjis.js');
const V='vita/data/data_3rd/text/',P='ru_pc_dec/ED6_DT22/',O=process.argv[2];fs.mkdirSync(O,{recursive:true});
const W=50,LN=12,RULE=Buffer.concat(Array(24).fill(Buffer.from([0x84,0xaa])));
const ptrs=b=>{const n=b.readUInt16LE(0)>>1;return [...Array(n)].map((_,i)=>b.readUInt16LE(2*i))};
const entry=(b,p,i)=>b.subarray(p[i],b.indexOf(0,skip(b,p[i],i+1<p.length?p[i+1]:b.length)));
function skip(b,s,e){for(let i=s;i<e;){if(b[i]===0)return i;i+=b[i]===7?2:b[i]>=0x81&&b[i]<=0x84?2:1}return e-1} // 07 00 is a colour code, not the end
const CODE=/^#-?\d*[A-Za-z]/;
function atoms(b,wide){const o=[];for(let i=0;i<b.length;){let n=1,w=0;
  if(b[i]===7)n=2;else if(b[i]===0x23&&CODE.test(b.toString('latin1',i,i+10)))n=CODE.exec(b.toString('latin1',i,i+10))[0].length;
  else if(b[i]>=0x81&&b[i]<=0x84){n=2;w=2}else if(b[i]>=0x20)w=1;
  o.push({b:b.subarray(i,i+n),w,c:w===0});i+=n}return o}
const cells=b=>atoms(b).reduce((s,a)=>s+a.w,0);
const split=(b,ch)=>{const o=[];let s=0;for(let i=0;i<b.length;){if(b[i]===ch){o.push(b.subarray(s,i));s=i+1;i++;continue}i+=b[i]===7?2:b[i]>=0x81&&b[i]<=0x84?2:1}o.push(b.subarray(s));return o};
const visible=b=>Buffer.concat(atoms(b).filter(a=>!a.c).map(a=>a.b)).toString('latin1').replace(/\x81@/g,'  ');
const KEEP=new Set(['орбал','Орбал','кое','по','из','во','какой','какие','какая','какое','кто','что','где','как','когда','чёрно','ярко','тёмно','давным','еле','чуть'].map(x=>toSjis(x).toString('latin1')));
const PAGENO=/^\s*\d+\s*\/\s*\d+\s*$/;
// ---- Vita page templates
function template(t){return split(t,2).map(pg=>{const ls=split(pg,1),imgs=[],ind=Array(LN).fill(0),cap=[];
  ls.forEach((l,i)=>{const s=l.toString('latin1');const m=s.match(/#-?\d+x#\d+y#\d+F/);if(m)imgs.push({i,code:m[0]});
    const c=s.match(/#1S(.*?)#2S(.*)$/);if(c&&i<LN){if(!(cap.length&&cap[cap.length-1].l===i-1))cap.push({i,l:i,n:c[1].length});else cap[cap.length-1].l=i;ind[i]=Math.max(13,0)}
    const v=visible(l);const k=v.match(/^ */)[0].length;if(k>=11&&v.trim()&&!PAGENO.test(v)&&i<LN)ind[i]=Math.min(k,16)});
  if(!imgs.length)return {imgs:[],ind:Array(LN).fill(0),cap:[]};
  // paragraph starts (4 extra spaces) and gaps inside the block get the common indent
  const base=Math.min(...ind.filter(x=>x));const first=ind.findIndex(x=>x);let last=ind.length-1;while(last>=0&&!ind[last])last--;
  for(let i=first;i<=last&&i>=0;i++)if(ind[i]||(i>first&&!/[A-Za-z]/.test(visible(ls[i]||Buffer.alloc(0)))))ind[i]=base;
  return {imgs,ind,cap}})}
// ---- Russian text -> logical items
function parse(t){const items=[],caps=[];let pend=null,col=null;
  const push=x=>items.push(x);
  split(t,2).forEach(pg=>{
    let ls=split(pg,1);const k=ls.findIndex(l=>PAGENO.test(visible(l).replace(/\x03/g,'')));if(k>=0)ls=ls.slice(0,k);
    let pad=0;while(ls.length&&!visible(ls[ls.length-1]).trim()&&!ls[ls.length-1].includes(0x23)){ls.pop();pad++}
    for(let l of ls){
      l=Buffer.from(l.toString('latin1').replace(/\x03/g,'').replace(/#-?\d+x#\d+y(#\d+F)?/g,'').replace(/#F/g,''),'latin1');
      let s=l.toString('latin1');const m=s.match(/#1S(.*?)#2S/);
      if(m){caps.push(m[1].replace(/\x81@/g,'').trim());s=s.slice(0,m.index)+s.slice(m.index+m[0].length);l=Buffer.from(s.replace(/^(\x81@| )+/,x=>x.length>=6?'\x81@\x81@\x81@\x81@\x81@\x81@\x81@\x81@':''),'latin1');if(!visible(l).trim()&&!l.includes(7))continue}
      const v=visible(l);const ind=v.match(/^ */)[0].length;const fw=(l.toString('latin1').replace(/^(\x07.|#\d*[A-Z])*/,'').match(/^(\x81@)*/)||[''])[0].length;
      if(!v.trim()){const codes=Buffer.concat(atoms(l).filter(a=>a.c).map(a=>a.b));push({k:'blank',codes});pend=null;continue}
      if(/^\s*(\x84\xaa){6}/.test(l.toString('latin1').replace(/^(\x07.|#\d*[A-Z])*/,''))){push({k:'rule',pre:Buffer.concat(atoms(l).slice(0,0)),codes:l});pend=null;continue}
      const head=/^(\x07[^\x10]|#9C)?\s*(\x81\x9f|\[|<)/.test(s.replace(/^(\x81@)+/,''))&&(/\x07|#9C|\x81\x9f/.test(s)||/^</.test(v.trim()));
      const wrapped=fw>=14; // the PC text flows around a picture with 8 full-width spaces
      const body=Buffer.from(l.toString('latin1').replace(/^((?:\x07.|#\d*[A-Z])*)(?:\x81@| )*/,'$1'),'latin1');
      const extra=wrapped?ind-16:ind; // paragraph indent
      const li=items[items.length-1];
      if(!head&&li&&li.k==='head'&&!/(\x81\x9f|>|\x07\x10|#16C)\s*(\x07\x10|#16C)?\s*$/.test(li.b.toString('latin1'))){li.b=Buffer.concat([li.b,Buffer.from(' '),body]);continue}
      if(head){push({k:'head',b:body});pend=null;continue}
      const hang=!wrapped&&ind>=8?ind:0;
      const pv=pend&&visible(pend.b).trimEnd(),hy=pend&&/[\xc0-\xdf\x7c]-$/.test(pv)&&/^[\xc0-\xdf\x7c]/.test(visible(body));
      const soft=pend&&!/[.!?:"]$/.test(pv)&&/^[\xc0-\xdf\x7c]/.test(visible(body));
      if(pend&&extra<3&&!hang&&!pend.hang&&(pend.full||soft||hy)){const keep=hy&&KEEP.has((pv.match(/([\xa0-\xdf\x5e\x7c]+)-$/)||['',''])[1]);
        pend.b=hy?Buffer.concat([keep?pend.b:pend.b.subarray(0,pend.b.length-1),body]):Buffer.concat([pend.b,Buffer.from(' '),body])}
      else{pend={k:'par',b:body,ind:hang?Math.min(hang,11):extra>=3?4:0,hang:hang?Math.min(hang,11):0};push(pend)}
      const first=visible(l).length;pend.len=v.length;pend.full=v.trimEnd().length-(wrapped?16:0)>=(wrapped?34:46)&&!hang}
    if(pad>=3||(pend&&pend.hang))push({k:'break'});});
  // a line is "full" only if the next word would not fit: approximated above by its length
  while(items.length&&['blank','break'].includes(items[items.length-1].k))items.pop();
  return {items,caps}}
function wordsOf(b){const o=[];let w=[],ww=0;for(const a of atoms(b)){if(!a.c&&(a.b[0]===0x20||(a.b[0]===0x81&&a.b[1]===0x40))){if(w.length)o.push({b:Buffer.concat(w),w:ww});w=[];ww=0}else{w.push(a.b);ww+=a.w}}if(w.length)o.push({b:Buffer.concat(w),w:ww});return o}
const stat={over:0,pages:[],capsLeft:0};
function layout(tpl,items,caps,pics){
  const pages=[];let pg,ln,ci=0;const T=i=>tpl[i]||{imgs:[],ind:Array(LN).fill(0),cap:[]};
  const open=()=>{pg=[];pages.push(pg);ln=0};
  const capAt=()=>T(pages.length-1).cap.find(c=>c.i===ln);
  const put=b=>{pg.push(b);ln++;if(ln>=LN)open()};
  // room for text on the current line; emits caption-only lines on the way
  const room=()=>{for(;;){const c=capAt(),ind=T(pages.length-1).ind[ln];if(c&&ci<caps.length){const t=caps[ci++],n=19;
        if(t.length<=n&&ind){const p=n-t.length,l=p>>1;return {pre:Buffer.concat([Buffer.from('#1S'),Buffer.alloc(l,0x20),uniB(t),Buffer.alloc(p-l,0x20),Buffer.from('#2S')]),w:W-13,ind:13}}
        put(Buffer.concat([Buffer.from('#1S'),uniB(t.slice(0,40)),Buffer.from('#2S')]));continue}
      return {pre:Buffer.alloc(ind,0x20),w:W-ind,ind}}};
  open();
  for(const it of items){
    if(it.k==='break'){if(ln>0){ // keep the lines a picture needs
        while(ln>0)put(Buffer.from(' '))}continue}
    if(it.k==='blank'){if(ln>0||it.codes.length)put(Buffer.concat([it.codes,Buffer.from(' ')]));continue}
    if(it.k==='rule'||it.k==='head'){
      const need=it.k==='head'?3:1;if(LN-ln<need&&ln>0&&it.k==='head')while(ln>0)put(Buffer.from(' '));
      let r=room();let g=0;while((it.k==='rule'&&r.ind)&&g++<LN){put(r.pre.length?r.pre:Buffer.from(' '));r=room()}
      if(it.k==='rule'){const c=it.codes.toString('latin1');put(Buffer.concat([Buffer.from((c.match(/^(\x07.|#\d*[A-Z])*/)||[''])[0],'latin1'),RULE,Buffer.from((c.match(/(\x07.|#\d*[A-Z])*$/)||[''])[0],'latin1')]))}
      else{let cur=[],w=0;for(const x of wordsOf(it.b)){if(cur.length&&w+1+x.w>r.w){put(Buffer.concat([r.pre,...cur]));r=room();cur=[];w=0}if(cur.length){cur.push(Buffer.from(' '));w++}cur.push(x.b);w+=x.w}put(Buffer.concat([r.pre,...cur]))}
      continue}
    let r=room(),cur=[Buffer.alloc(it.ind,0x20)],w=it.ind,n=0;
    for(const x of wordsOf(it.b)){if(n&&w+1+x.w>r.w){put(Buffer.concat([r.pre,...cur]));r=room();cur=[Buffer.alloc(it.hang,0x20)];w=it.hang;n=0}
      if(n){cur.push(Buffer.from(' '));w++}cur.push(x.b);w+=x.w;n++;if(w>r.w)stat.over++}
    put(Buffer.concat([r.pre,...cur]))}
  if(!pg.length)pages.pop();
  // captions whose page was not reached
  stat.capsLeft+=caps.length-ci;
  while(pages.length<tpl.length&&tpl.slice(pages.length).some(t=>t.imgs.length)){stat.short=(stat.short||0)+1;open()}
  const N=pages.length;let col=Buffer.alloc(0);
  return Buffer.concat(pages.flatMap((p,i)=>{const L=p.slice();while(L.length<LN)L.push(Buffer.from(' '));
    for(const im of T(i).imgs)if(im.i<LN)L[im.i]=Buffer.concat([Buffer.from(im.code),L[im.i]]);
    const head=i?Buffer.concat([Buffer.from([2]),col,Buffer.from([3]),Buffer.from(pics?'#F':'')]):Buffer.alloc(0);
    const s=Buffer.concat(L).toString('latin1');const m=[...s.matchAll(/\x07([\x00-\x20])|#(\d+)C/g)].pop();if(m)col=Buffer.from([7,m[2]!==undefined?+m[2]:m[1].charCodeAt(0)]);
    const no=`${i+1} / ${N}`;return [head,...L.flatMap((x,k)=>k?[Buffer.from([1]),x]:[x]),Buffer.from([1]),Buffer.from(' '.repeat(i+1>9?16:17)+no)]}))}
const uniB=s=>Buffer.from(s,'latin1'); // captions are Vita bytes already
for(let n=1;n<=16;n++){const f=String(n).padStart(2,'0');const a=fs.readFileSync(V+`t_book${f}._dt`),b=fs.readFileSync(P+`T_BOOK${f}._DT`);const pa=ptrs(a),pb=ptrs(b);if(pa.length!==pb.length)throw new Error(f);
  const out=[],off=[];let o=pa.length*2;const info=[];
  for(let i=0;i<pa.length;i++){let r;
    if(i%2===0)r=conv(entry(b,pb,i));
    else{const vt=entry(a,pa,i),pt=entry(b,pb,i);const tpl=template(vt);
      // PC bytes -> Vita bytes line by line (image codes survive, voice codes do not matter here)
      const ru=conv(pt);const {items,caps}=parse(ru);
      // captions are Vita bytes already
      const pics=tpl.some(t=>t.imgs.length);
      r=layout(tpl,items,caps,pics);info.push(split(vt,2).length+'>'+split(r,2).length)}
    off.push(o);out.push(r,Buffer.from([0]));o+=r.length+1}
  if(o>0xffff)throw new Error('too big '+f);
  const h=Buffer.alloc(pa.length*2);off.forEach((x,i)=>h.writeUInt16LE(x,2*i));fs.writeFileSync(O+`/t_book${f}._dt`,Buffer.concat([h,...out]));console.log('book',f,info.join(' '),o)}
console.log(stat);



