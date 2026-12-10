// Dompetku, versi Firebase. Data per pengguna di Firestore, rekening koran dibaca Gemini (Firebase AI Logic).
import { CFG } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, getDoc, getDocs, setDoc, deleteDoc, onSnapshot, writeBatch } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { getAI, getGenerativeModel, GoogleAIBackend } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js';

const fapp=initializeApp(CFG.firebase);
if(CFG.recaptchaSiteKey){try{initializeAppCheck(fapp,{provider:new ReCaptchaEnterpriseProvider(CFG.recaptchaSiteKey),isTokenAutoRefreshEnabled:true})}catch(e){console.warn('App Check',e)}}
const auth=getAuth(fapp);
let fdb;try{fdb=initializeFirestore(fapp,{ignoreUndefinedProperties:true,localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})})}catch(e){fdb=getFirestore(fapp)}
let model=null;try{model=getGenerativeModel(getAI(fapp,{backend:new GoogleAIBackend()}),{model:CFG.geminiModel,generationConfig:{responseMimeType:'application/json',temperature:0}})}catch(e){console.warn('Gemini',e)}
const ADMIN=String(CFG.adminEmail||'').trim().toLowerCase();


const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const CATS={out:['Makan & minum','Transportasi','Belanja','Tagihan','Langganan','Pulsa & kuota','Hiburan','Kesehatan','Pendidikan','Lainnya'],in:['Gaji','Bonus','Usaha','Hadiah','Bunga','Lainnya']};
const SLOT={'Makan & minum':1,'Transportasi':2,'Belanja':3,'Tagihan':4,'Langganan':5,'Pulsa & kuota':6,'Hiburan':7,'Kesehatan':8};
const MON=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'],MS=MON.map(m=>m.slice(0,3));
const KIND={bank:'Bank',ewallet:'E-money',cash:'Tunai'};
const fmt=n=>(n<0?'−':'')+'Rp '+Math.abs(Math.round(n)).toLocaleString('id-ID');
const short=n=>{const a=Math.abs(n);return a>=1e6?(n/1e6).toLocaleString('id-ID',{maximumFractionDigits:1})+' jt':a>=1e3?Math.round(n/1e3)+' rb':String(Math.round(n))};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const pd=s=>new Date(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10));
const addD=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const wkS=d=>addD(d,-((d.getDay()+6)%7));
const digits=v=>Number(String(v).replace(/\D/g,''))||0;
const uid=p=>(p||'t')+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const docs=new Map();let col=null,per='month',anchor=new Date(),q='',ft='all',fa='all',T=[],A=[],S=[],C={};

/* ---------- storage (Firestore: users/{uid}/items/{id}) ---------- */
const status=t=>$('#st').textContent=t;
const fail=e=>{console.error(e);status('Gagal menyimpan ('+(e&&e.code||'error')+'). Cek koneksi lalu coba lagi.')};
function put(d){docs.set(d.id,d);render();if(col)setDoc(doc(col,d.id),d).catch(fail)}
function del(id){docs.delete(id);render();if(col)deleteDoc(doc(col,id)).catch(fail)}
async function putMany(list){list.forEach(d=>docs.set(d.id,d));render();if(!col)return;for(let i=0;i<list.length;i+=400){const b=writeBatch(fdb);list.slice(i,i+400).forEach(d=>b.set(doc(col,d.id),d));status(`Menyimpan ${Math.min(i+400,list.length)}/${list.length}…`);try{await b.commit()}catch(e){fail(e);return}}status('Tersinkron ke akunmu')}
async function delMany(ids){ids.forEach(id=>docs.delete(id));render();if(!col)return;for(let i=0;i<ids.length;i+=400){const b=writeBatch(fdb);ids.slice(i,i+400).forEach(id=>b.delete(doc(col,id)));try{await b.commit()}catch(e){fail(e);return}}}

let tt;function toast(m,undo){$('#tmsg').textContent=m;const b=$('#tundo');b.hidden=!undo;b.onclick=()=>{undo();$('#toast').classList.remove('on')};$('#toast').classList.add('on');clearTimeout(tt);tt=setTimeout(()=>$('#toast').classList.remove('on'),undo?6000:2600)}

/* ---------- derive ---------- */
function derive(){const all=[...docs.values()];T=all.filter(d=>d.kind==='tx');A=all.filter(d=>d.kind==='acc').sort((a,b)=>(a.ts||0)-(b.ts||0));S=all.filter(d=>d.kind==='sub').sort((a,b)=>a.day-b.day);const c=docs.get('cfg')||{};C={w:c.budgetW||0,m:c.budgetM||c.budget||0,s:c.saveM||0}}
const accName=id=>(A.find(a=>a.id===id)||{}).name||'Tanpa rekening';
function accBal(a){let b=a.start||0;const s=a.startDate||'';T.forEach(t=>{if(t.date<s)return;if(t.acc===a.id)b+=t.type==='in'?t.amt:-t.amt;if(t.type==='tf'&&t.to===a.id)b+=t.amt});return b}
const loose=()=>T.filter(t=>t.type!=='tf'&&!A.some(a=>a.id===t.acc));
function range(p,d){if(p==='week'){const s=wkS(d);return[ymd(s),ymd(addD(s,6))]}return[ymd(new Date(d.getFullYear(),d.getMonth(),1)),ymd(new Date(d.getFullYear(),d.getMonth()+1,0))]}
const inR=(t,[s,e])=>t.date>=s&&t.date<=e;
const sum=(l,ty)=>l.reduce((s,t)=>s+(t.type===ty?t.amt:0),0);
function prevAnchor(){return per==='week'?addD(anchor,-7):new Date(anchor.getFullYear(),anchor.getMonth()-1,1)}
function plabel(){const[s,e]=range(per,anchor).map(pd);if(per==='month')return MON[s.getMonth()]+' '+s.getFullYear();return s.getMonth()===e.getMonth()?`${s.getDate()}–${e.getDate()} ${MS[e.getMonth()]} ${e.getFullYear()}`:`${s.getDate()} ${MS[s.getMonth()]} – ${e.getDate()} ${MS[e.getMonth()]} ${e.getFullYear()}`}
const delta=(a,b,w)=>b?`${a>=b?'▲':'▼'} ${Math.abs(Math.round((a-b)/b*100))}% vs ${w}`:`${w}: –`;

/* ---------- render ---------- */
function render(){derive();
 const R=range(per,anchor),P=range(per,prevAnchor()),cur=T.filter(t=>inR(t,R)),prv=T.filter(t=>inR(t,P)),w=per==='week'?'minggu lalu':'bulan lalu';
 $('#plabel').textContent=plabel();$$('.top .seg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.per===per));
 const tot=A.reduce((s,a)=>s+accBal(a),0)+loose().reduce((s,t)=>s+(t.type==='in'?t.amt:-t.amt),0);$('#bal').textContent=fmt(tot);
 const i1=sum(cur,'in'),o1=sum(cur,'out'),i0=sum(prv,'in'),o0=sum(prv,'out');
 $('#kin').textContent=fmt(i1);$('#kin2').textContent=delta(i1,i0,w);$('#kout').textContent=fmt(o1);$('#kout2').textContent=delta(o1,o0,w);
 $('#ksave').textContent=fmt(i1-o1);$('#ksave2').textContent=(i0||o0)?`${w}: ${fmt(i0-o0)}`:'';$('#krate').textContent=i1?Math.round((i1-o1)/i1*100)+'%':'–';
 rings();drawWeeks();donut(cur);accs();subs();list(cur)}

function ringSvg(p,color){const r=50,c=2*Math.PI*r,l=Math.min(1,Math.max(0,p))*c;return`<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--mist)" stroke-width="12"/>${l>0?`<circle cx="60" cy="60" r="${r}" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${l} ${c}"/>`:''}</svg>`}
function rings(){const wk=range('week',anchor),mo=range('month',anchor),wt=T.filter(t=>inR(t,wk)),mt=T.filter(t=>inR(t,mo));
 const wo=sum(wt,'out'),mo2=sum(mt,'out'),sv=sum(mt,'in')-mo2,ws=pd(wk[0]);
 const one=(title,v,tg,goal,sub)=>{if(!tg)return`<div><div class="ring">${ringSvg(0)}<div class="c"><span class="muted">–</span></div></div><div class="t">${title}</div><div class="s">${fmt(v)} · belum ada target</div></div>`;
  const p=v/tg,bad=!goal&&p>1;const s=goal?(v>=tg?'Target tercapai':`Kurang ${fmt(tg-v)}`):(bad?`Lewat ${fmt(v-tg)}`:`Sisa ${fmt(tg-v)}`);
  return`<div><div class="ring">${ringSvg(p,bad?'var(--bad)':'var(--gd)')}<div class="c"><b>${Math.max(0,Math.round(p*100))}%</b><span class="muted" style="font-size:12px">${short(Math.max(v,0))} / ${short(tg)}</span></div></div><div class="t">${title}</div><div class="s${bad?' bad':''}">${sub} · ${s}</div></div>`};
 $('#rings').innerHTML=one('Belanja mingguan',wo,C.w,false,`${ws.getDate()} ${MS[ws.getMonth()]}`)+one('Belanja bulanan',mo2,C.m,false,MS[pd(mo[0]).getMonth()])+one('Tabungan bulanan',sv,C.s,true,MS[pd(mo[0]).getMonth()])}

let WK=[];
function drawWeeks(){const s=$('#wksvg'),W=s.clientWidth,H=s.clientHeight;if(!W)return;const n=W<520?6:10,end=wkS(anchor);
 WK=[];for(let i=n-1;i>=0;i--){const a=addD(end,-7*i),r=[ymd(a),ymd(addD(a,6))],l=T.filter(t=>inR(t,r));WK.push({a,i:sum(l,'in'),o:sum(l,'out')})}
 const raw=Math.max(...WK.map(w=>Math.max(w.i,w.o)));$('#tip').style.opacity=0;
 if(!raw){s.innerHTML=`<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="currentColor" opacity=".55" font-size="14">Belum ada transaksi di ${n} minggu ini</text>`;return}
 const st=10**Math.floor(Math.log10(raw/2)),mx=Math.ceil(raw/2/st)*st*2,L=W<520?40:54,Rg=28,Tp=14,B=28;
 const x=i=>L+(W-L-Rg)*(i/(n-1)),y=v=>Tp+(H-Tp-B)*(1-v/mx);let o='';
 [0,.5,1].forEach(f=>{o+=`<line x1="${L}" x2="${W-Rg}" y1="${y(mx*f)}" y2="${y(mx*f)}" stroke="currentColor" opacity=".1"/><text x="${L-8}" y="${y(mx*f)+4}" text-anchor="end" font-size="12" fill="currentColor" opacity=".6">${short(mx*f)}</text>`});
 WK.forEach((w,i)=>{if(n<=6||i%2===(n-1)%2)o+=`<text x="${x(i)}" y="${H-8}" text-anchor="middle" font-size="12" fill="currentColor" opacity="${i===n-1?.95:.6}" font-weight="${i===n-1?600:400}">${w.a.getDate()} ${MS[w.a.getMonth()]}</text>`});
 o+=`<line id="xh" y1="${Tp}" y2="${H-B}" stroke="currentColor" opacity="0"/>`;
 [['i','var(--in)'],['o','var(--out)']].forEach(([k,c])=>{o+=`<polyline fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" points="${WK.map((w,i)=>x(i)+','+y(w[k])).join(' ')}"/>`+WK.map((w,i)=>`<circle cx="${x(i)}" cy="${y(w[k])}" r="4" fill="${c}" stroke="var(--card)" stroke-width="2"/>`).join('')});
 o+=`<rect id="hit" x="${L-10}" y="0" width="${W-L-Rg+20}" height="${H}" fill="transparent"/>`;s.innerHTML=o;
 const hit=$('#hit'),tip=$('#tip'),xh=$('#xh');
 const mv=e=>{const r=s.getBoundingClientRect(),px=e.clientX-r.left,i=Math.max(0,Math.min(n-1,Math.round((px-L)/((W-L-Rg)/(n-1))))),w=WK[i],e2=addD(w.a,6);
  xh.setAttribute('x1',x(i));xh.setAttribute('x2',x(i));xh.setAttribute('opacity',.35);
  tip.innerHTML=`<b>${w.a.getDate()} ${MS[w.a.getMonth()]} – ${e2.getDate()} ${MS[e2.getMonth()]}</b><br>Pemasukan ${fmt(w.i)}<br>Pengeluaran ${fmt(w.o)}<br>Tersimpan ${fmt(w.i-w.o)}`;
  tip.style.opacity=1;const tw=tip.offsetWidth;tip.style.left=Math.max(0,Math.min(W-tw,x(i)+12-(x(i)+12+tw>W?tw+24:0)))+'px';tip.style.top='8px'};
 hit.addEventListener('pointermove',mv);hit.addEventListener('pointerdown',mv);hit.addEventListener('pointerleave',()=>{tip.style.opacity=0;xh.setAttribute('opacity',0)})}
const ro=new ResizeObserver(drawWeeks);ro.observe($('#wksvg'));

function donut(cur){const g={};cur.filter(t=>t.type==='out').forEach(t=>g[t.cat]=(g[t.cat]||0)+t.amt);
 const e=Object.entries(g).sort((a,b)=>b[1]-a[1]),tot=e.reduce((s,x)=>s+x[1],0);$('#dtot').textContent=short(tot);$('#dsub').textContent=plabel()+(tot?' · '+fmt(tot):'');
 const r=78,c=2*Math.PI*r;let acc=0,o=`<circle cx="100" cy="100" r="${r}" fill="none" stroke="var(--mist)" stroke-width="26"/>`;
 e.forEach(([k,v])=>{const l=c*v/tot,col=SLOT[k]?`var(--k${SLOT[k]})`:'var(--k0)';o+=`<circle cx="100" cy="100" r="${r}" fill="none" stroke="${col}" stroke-width="26" stroke-dasharray="${Math.max(l-(e.length>1?2:0),.5)} ${c}" stroke-dashoffset="${-acc}"><title>${esc(k)}: ${fmt(v)}</title></circle>`;acc+=l});
 $('#dsvg').innerHTML=o;
 $('#dleg').innerHTML=e.length?e.map(([k,v])=>`<div><i class="sw" style="background:${SLOT[k]?`var(--k${SLOT[k]})`:'var(--k0)'}"></i><span>${esc(k)}</span><span class="v">${fmt(v)}</span><span class="p">${Math.round(v/tot*100)}%</span></div>`).join(''):'<p class="muted">Belum ada pengeluaran di periode ini.</p>'}

function accs(){const mo=range('month',anchor),l=loose();
 $('#accs').innerHTML=A.map(a=>{const b=accBal(a),n=T.filter(t=>(t.acc===a.id||t.to===a.id)&&inR(t,mo)).length;return`<button class="acc" data-acc="${esc(a.id)}"><div class="k">${KIND[a.type]||'Bank'}</div><div class="n">${esc(a.name)}</div><div class="b${b<0?' neg':''}">${fmt(b)}</div><div class="k">${n} transaksi bulan ini</div></button>`}).join('')
 +(l.length?`<div class="acc" style="cursor:default"><div class="k">Belum dipilih</div><div class="n">Tanpa rekening</div><div class="b">${fmt(l.reduce((s,t)=>s+(t.type==='in'?t.amt:-t.amt),0))}</div><div class="k">${l.length} transaksi lama</div></div>`:'')
 +`<button class="acc add" data-open="acc">+ Tambah rekening<br><span class="k">bank, e-money, tunai</span></button>`;
 const opts=`<option value="all">Semua rekening</option>`+A.map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');$('#fa').innerHTML=opts;$('#fa').value=A.some(a=>a.id===fa)?fa:(fa='all')}

function subDone(s,ym){return T.some(t=>t.subId===s.id&&t.date.slice(0,7)===ym)}
function subs(){const mo=range('month',anchor),ym=mo[0].slice(0,7),last=+mo[1].slice(8),today=ymd(new Date()),tot=S.reduce((x,s)=>x+s.amt,0),mout=sum(T.filter(t=>inR(t,mo)),'out');
 $('#subtotal').textContent=fmt(tot);$('#subsub').textContent=S.length?`${MON[pd(mo[0]).getMonth()]} · ${mout?Math.round(tot/mout*100)+'% dari pengeluaran bulan ini':'tagihan rutin'}`:'Claude, Spotify, kuota, dan lainnya';
 $('#subs').innerHTML=S.length?S.map(s=>{const d=ym+'-'+pad(Math.min(s.day,last)),done=subDone(s,ym);
  return`<div class="sub" data-sub="${esc(s.id)}"><div><div class="n">${esc(s.name)}</div><div class="muted">tgl ${s.day} · ${esc(accName(s.acc))} · ${esc(s.cat)}</div></div><div class="a">${fmt(s.amt)}</div>${done?'<span class="chip ok">✓ Tercatat</span>':`<button class="chip ${d<=today?'due':''}" data-pay="${esc(s.id)}">${d<=today?'Catat bayar':'Tgl '+s.day}</button>`}</div>`}).join('')
  :`<div class="empty" style="padding:16px 0">Belum ada langganan. Tambahkan Claude, Spotify, kuota, dll.<br>agar terlihat berapa yang rutin keluar tiap bulan.</div>`}

function list(cur){const qq=q.toLowerCase();let L=cur.filter(t=>(ft==='all'||t.type===ft)&&(fa==='all'||t.acc===fa||t.to===fa)&&(!qq||(t.note||'').toLowerCase().includes(qq)||(t.cat||'').toLowerCase().includes(qq)))
  .sort((a,b)=>a.date===b.date?(b.ts||0)-(a.ts||0):(a.date<b.date?1:-1));
 $('#lsub').textContent=plabel()+` · ${L.length} transaksi`;
 if(!T.length){$('#list').innerHTML=`<div class="empty">Belum ada transaksi. Mulai dengan menambahkan rekening, lalu impor rekening koran atau catat manual.<br><button data-open="acc">+ Tambah rekening</button><button data-open="imp">Impor rekening koran</button><button id="demo">Lihat dengan contoh data</button></div>`;return}
 if(!L.length){$('#list').innerHTML=`<div class="empty">Tidak ada transaksi yang cocok di ${esc(plabel())}.</div>`;return}
 let h='',cd='';L.forEach(t=>{if(t.date!==cd){cd=t.date;const n=L.filter(x=>x.date===cd).reduce((s,x)=>s+(x.type==='in'?x.amt:x.type==='out'?-x.amt:0),0);h+=`<div class="day"><span>${pd(cd).toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long'})}</span><span>${fmt(n)}</span></div>`}
  const tf=t.type==='tf';h+=`<div class="tx" data-id="${esc(t.id)}"><div><div class="c">${tf?`${esc(accName(t.acc))} → ${esc(accName(t.to))}`:esc(t.cat)}<span class="tag">${tf?'Transfer':esc(accName(t.acc))}</span></div>${t.note?`<div class="n">${esc(t.note)}</div>`:''}</div><div class="a ${tf?'tf':''}">${tf?'⇄ ':t.type==='out'?'−':'+'}${fmt(t.amt)}</div><div class="x"><button data-a="e">Ubah</button><button data-a="d">Hapus</button></div></div>`});
 $('#list').innerHTML=h}

/* ---------- panels ---------- */
let ptype='out',editTx=null,editAcc=null,editSub=null;
const accOpts=(sel,none)=>(none?'<option value="">Tanpa rekening</option>':'')+A.map(a=>`<option value="${esc(a.id)}"${a.id===sel?' selected':''}>${esc(a.name)}</option>`).join('');
function open(p,id){derive();$$('#ov form').forEach(f=>f.hidden=f.dataset.p!==p);$('.sheet').classList.toggle('wide',p==='imp');$('#ov').hidden=false;
 const T0={tx:'Catat transaksi',acc:'Rekening',sub:'Langganan',set:'Target',imp:'Impor rekening koran',mem:'Anggota'};if(p==='mem')loadMembers();$('#shT').textContent=T0[p];
 if(p==='tx')openTx(id);if(p==='acc')openAcc(id);if(p==='sub')openSub(id);
 if(p==='set'){$('#gw').value=C.w?C.w.toLocaleString('id-ID'):'';$('#gm').value=C.m?C.m.toLocaleString('id-ID'):'';$('#gs').value=C.s?C.s.toLocaleString('id-ID'):''}
 if(p==='imp'){$('#iacc').innerHTML=A.length?accOpts(A[0].id):'<option value="">Tambah rekening dulu</option>';$('#ist').textContent=A.length?((GKEY||model)?'Rekening koran dibaca oleh Gemini':'Gemini belum aktif, hanya CSV/Excel yang bisa dibaca')+', lalu kamu periksa dulu sebelum disimpan.':'Tambahkan rekening dulu agar transaksi masuk ke rekening yang benar.'}
 setTimeout(()=>{const f=$(`#ov form[data-p=${p}] input:not([type=file])`);f&&f.focus()},50)}
function close(){$('#ov').hidden=true}
$('#shX').addEventListener('click',close);$('#ov').addEventListener('click',e=>{if(e.target.id==='ov')close()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#ov').hidden)close()});
document.addEventListener('click',e=>{const o=e.target.closest('[data-open]');if(o)open(o.dataset.open);if(e.target.id==='demo')demo()});
document.addEventListener('input',e=>{if(e.target.classList.contains('money')){const d=e.target.value.replace(/\D/g,'');e.target.value=d?Number(d).toLocaleString('id-ID'):''}});

function setPT(t,cat){ptype=t;$$('[data-p=tx] .seg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===t));$('#tio').hidden=t==='tf';$('#ttf').hidden=t!=='tf';
 if(t!=='tf')$('#tcat').innerHTML=CATS[t].map(c=>`<option${c===cat?' selected':''}>${esc(c)}</option>`).join('')}
$$('[data-p=tx] .seg button').forEach(b=>b.addEventListener('click',()=>setPT(b.dataset.t)));
function openTx(id){const t=id&&docs.get(id);editTx=t?id:null;$('#tdel').hidden=!t;$('#shT').textContent=t?'Ubah transaksi':'Catat transaksi';
 const a0=A[0]?A[0].id:'';$('#tacc').innerHTML=accOpts(t?t.acc:a0,true);$('#tfrom').innerHTML=accOpts(t?t.acc:a0);$('#tto').innerHTML=accOpts(t?t.to:(A[1]||{}).id);
 setPT(t?t.type:'out',t&&t.cat);$('#tamt').value=t?t.amt.toLocaleString('id-ID'):'';$('#tnote').value=t?t.note||'':'';$('#tdate').value=t?t.date:ymd(new Date())}
$('[data-p=tx]').addEventListener('submit',e=>{e.preventDefault();const a=digits($('#tamt').value);if(!a){toast('Isi jumlahnya dulu');return}
 if(ptype==='tf'&&(A.length<2||$('#tfrom').value===$('#tto').value)){toast('Transfer butuh dua rekening berbeda');return}
 const o=editTx&&docs.get(editTx),t={kind:'tx',id:editTx||uid(),type:ptype,amt:a,date:$('#tdate').value||ymd(new Date()),note:$('#tnote').value.trim().slice(0,100),ts:o?o.ts:Date.now()};
 if(ptype==='tf'){t.acc=$('#tfrom').value;t.to=$('#tto').value;t.cat='Transfer'}else{t.acc=$('#tacc').value;t.cat=$('#tcat').value}
 if(o&&o.subId)t.subId=o.subId;if(o&&o.src)t.src=o.src;
 put(t);anchor=pd(t.date);render();toast(editTx?'Perubahan disimpan':'Transaksi '+fmt(a)+' dicatat');if(editTx)close();else{$('#tamt').value='';$('#tnote').value='';$('#tamt').focus()}});
$('#tdel').addEventListener('click',()=>{const t=docs.get(editTx);if(!t)return;del(t.id);close();toast('Transaksi dihapus',()=>put(t))});
$('#list').addEventListener('click',e=>{const b=e.target.closest('button[data-a]');if(!b)return;const id=b.closest('[data-id]').dataset.id;if(b.dataset.a==='e')open('tx',id);else{const t=docs.get(id);del(id);toast('Transaksi dihapus',()=>put(t))}});

function openAcc(id){const a=id&&docs.get(id);editAcc=a?id:null;$('#adel').hidden=!a;$('#aname').value=a?a.name:'';$('#akind').value=a?a.type:'bank';$('#astart').value=a&&a.start?a.start.toLocaleString('id-ID'):'';$('#adate').value=a?a.startDate||'':''}
$('#aname').addEventListener('change',()=>{const v=$('#aname').value.toLowerCase();if(/gopay|ovo|dana|shopeepay|linkaja|flazz|e-?money|brizzi|tapcash/.test(v))$('#akind').value='ewallet';else if(/tunai|cash|dompet/.test(v))$('#akind').value='cash'});
$('[data-p=acc]').addEventListener('submit',e=>{e.preventDefault();const n=$('#aname').value.trim();if(!n){toast('Isi nama rekening');return}const o=editAcc&&docs.get(editAcc);
 put({kind:'acc',id:editAcc||uid('a'),name:n.slice(0,40),type:$('#akind').value,start:digits($('#astart').value),startDate:$('#adate').value||'',ts:o?o.ts:Date.now()});close();toast('Rekening disimpan')});
$('#adel').addEventListener('click',()=>{const a=docs.get(editAcc);if(!a)return;del(a.id);close();toast('Rekening dihapus. Transaksinya tetap ada',()=>put(a))});
$('#accs').addEventListener('click',e=>{const b=e.target.closest('[data-acc]');if(b)open('acc',b.dataset.acc)});

function openSub(id){const s=id&&docs.get(id);editSub=s?id:null;$('#sdel').hidden=!s;$('#sname').value=s?s.name:'';$('#samt').value=s?s.amt.toLocaleString('id-ID'):'';$('#sday').value=s?s.day:1;$('#scat').value=s?s.cat:'Langganan';$('#sacc').innerHTML=accOpts(s?s.acc:(A[0]||{}).id,true)}
$('#spre').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;$('#sname').value=b.textContent;$('#scat').value=/kuota/i.test(b.textContent)?'Pulsa & kuota':'Langganan';$('#samt').focus()});
$('[data-p=sub]').addEventListener('submit',e=>{e.preventDefault();const n=$('#sname').value.trim(),a=digits($('#samt').value);if(!n||!a){toast('Isi nama dan biayanya');return}
 put({kind:'sub',id:editSub||uid('s'),name:n.slice(0,40),amt:a,day:Math.min(31,Math.max(1,+$('#sday').value||1)),cat:$('#scat').value,acc:$('#sacc').value});close();toast('Langganan disimpan')});
$('#sdel').addEventListener('click',()=>{const s=docs.get(editSub);if(!s)return;del(s.id);close();toast('Langganan dihapus',()=>put(s))});
$('#subs').addEventListener('click',e=>{const p=e.target.closest('[data-pay]');if(p){const s=docs.get(p.dataset.pay),mo=range('month',anchor),d=mo[0].slice(0,8)+pad(Math.min(s.day,+mo[1].slice(8)));
  put({kind:'tx',id:'sub-'+s.id+'-'+d.slice(0,7),type:'out',amt:s.amt,cat:s.cat,acc:s.acc||'',note:s.name,date:d,subId:s.id,ts:Date.now()});toast(s.name+' '+fmt(s.amt)+' dicatat');return}
 const r=e.target.closest('[data-sub]');if(r)open('sub',r.dataset.sub)});

$('[data-p=set]').addEventListener('submit',e=>{e.preventDefault();put({id:'cfg',kind:'cfg',budgetW:digits($('#gw').value),budgetM:digits($('#gm').value),saveM:digits($('#gs').value)});close();toast('Target disimpan')});

/* ---------- controls ---------- */
$$('.top .seg button').forEach(b=>b.addEventListener('click',()=>{per=b.dataset.per;render()}));
function shift(k){if(per==='week')anchor=addD(anchor,7*k);else{const n=new Date(anchor.getFullYear(),anchor.getMonth()+k,1),t=new Date();anchor=n.getFullYear()===t.getFullYear()&&n.getMonth()===t.getMonth()?t:(n<t?new Date(n.getFullYear(),n.getMonth()+1,0):n)}render()}
$('#prev').addEventListener('click',()=>shift(-1));$('#next').addEventListener('click',()=>shift(1));
$('#q').addEventListener('input',e=>{q=e.target.value;render()});$('#ft').addEventListener('change',e=>{ft=e.target.value;render()});$('#fa').addEventListener('change',e=>{fa=e.target.value;render()});
$('#csv').addEventListener('click',async()=>{const rows=[['Tanggal','Jenis','Kategori','Rekening','Ke rekening','Catatan','Jumlah']].concat([...T].sort((a,b)=>a.date<b.date?-1:1).map(t=>[t.date,{in:'Pemasukan',out:'Pengeluaran',tf:'Transfer'}[t.type],t.cat,accName(t.acc),t.type==='tf'?accName(t.to):'',t.note||'',t.type==='out'?-t.amt:t.amt]));
 const csv=rows.map(r=>r.map(v=>/[",\n]/.test(String(v))?'"'+String(v).replace(/"/g,'""')+'"':v).join(',')).join('\n');
 try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'}));a.download='dompetku-'+ymd(new Date())+'.csv';document.body.appendChild(a);a.click();a.remove();toast('CSV diunduh')}catch(e){try{await navigator.clipboard.writeText(csv);toast('CSV disalin')}catch(e2){toast('Gagal mengekspor')}}});
let arm=false;$('#wipe').addEventListener('click',()=>{const b=$('#wipe');if(!arm){arm=true;b.textContent='Yakin? Klik lagi untuk menghapus';setTimeout(()=>{arm=false;b.textContent='Hapus semua transaksi'},4000);return}
 arm=false;b.textContent='Hapus semua transaksi';const ids=T.map(t=>t.id);delMany(ids);toast('Semua transaksi dihapus. Rekening & langganan tetap ada')});

function demo(){const now=new Date(),b={kind:'acc',id:uid('a'),name:'BCA (contoh)',type:'bank',start:4200000,startDate:'',ts:1},g={kind:'acc',id:uid('a'),name:'GoPay (contoh)',type:'ewallet',start:1500000,startDate:'',ts:2},L=[b,g];
 const ex=[['Makan & minum',[25,60]],['Transportasi',[15,45]],['Belanja',[50,300]],['Hiburan',[40,150]]];
 for(let w=9;w>=0;w--){const ws=addD(wkS(now),-7*w);for(let d=0;d<7;d++){const day=addD(ws,d);if(day>now)break;const ds=ymd(day);
   if(day.getDate()===25)L.push({kind:'tx',id:uid(),type:'in',amt:8500000,cat:'Gaji',acc:b.id,note:'Gaji (contoh)',date:ds,ts:1});
   if(d%2===0){const[c,[lo,hi]]=ex[(d+w)%4];L.push({kind:'tx',id:uid(),type:'out',amt:Math.round((lo+Math.random()*(hi-lo)))*1000,cat:c,acc:d%4?g.id:b.id,note:c+' (contoh)',date:ds,ts:2})}
   if(d===5)L.push({kind:'tx',id:uid(),type:'tf',amt:250000,cat:'Transfer',acc:b.id,to:g.id,note:'Top up GoPay (contoh)',date:ds,ts:3})}}
 putMany(L);toast('Contoh data ditambahkan. Hapus lewat "Hapus semua transaksi" dan rekeningnya')}

/* ---------- import ---------- */
let IMP=[],IOPEN=null,ibuf=null;
const loadJS=src=>new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('Gagal memuat '+src));document.head.appendChild(s)});
async function pdfText(buf,pw){const V='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';if(!window.pdfjsLib){await loadJS(V+'pdf.worker.min.js');await loadJS(V+'pdf.min.js');window.pdfjsLib.GlobalWorkerOptions.workerSrc=V+'pdf.worker.min.js'}
 const doc=await window.pdfjsLib.getDocument({data:new Uint8Array(buf.slice(0)),password:pw||undefined}).promise;let out='';
 for(let p=1;p<=doc.numPages;p++){$('#ist').textContent=`Membuka PDF, halaman ${p}/${doc.numPages}…`;const c=await (await doc.getPage(p)).getTextContent(),rows=[];
  c.items.forEach(it=>{if(!it.str.trim())return;const y=it.transform[5],x=it.transform[4];let r=rows.find(r=>Math.abs(r.y-y)<3);if(!r)rows.push(r={y,i:[]});r.i.push({x,s:it.str})});
  rows.sort((a,b)=>b.y-a.y).forEach(r=>out+=r.i.sort((a,b)=>a.x-b.x).map(i=>i.s).join('  ')+'\n');out+='\n'}return out}
async function fileText(f,pw){const n=f.name.toLowerCase();if(n.endsWith('.pdf'))return pdfText(ibuf||(ibuf=await f.arrayBuffer()),pw);
 if(/\.xlsx?$/.test(n)){if(!window.XLSX)await loadJS('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');const wb=window.XLSX.read(await f.arrayBuffer(),{type:'array'});return wb.SheetNames.map(s=>window.XLSX.utils.sheet_to_csv(wb.Sheets[s])).join('\n')}
 return f.text()}
$('#ifile').addEventListener('change',()=>{ibuf=null;$('#ipw').hidden=true;$('#ipass').value=''});

const MID={jan:1,feb:2,mar:3,apr:4,mei:5,may:5,jun:6,jul:7,agu:8,agt:8,aug:8,sep:9,okt:10,oct:10,nov:11,des:12,dec:12};
function pDate(s){s=String(s).trim();let m;if(m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))return`${m[1]}-${pad(m[2])}-${pad(m[3])}`;
 if(m=s.match(/^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?/)){const y=m[3]?(m[3].length===2?'20'+m[3]:m[3]):new Date().getFullYear();return`${y}-${pad(m[2])}-${pad(m[1])}`}
 if(m=s.match(/^(\d{1,2})[\s\-]([A-Za-z]{3})[a-z]*[\s\-](\d{2,4})/)){const mm=MID[m[2].toLowerCase()];if(mm)return`${m[3].length===2?'20'+m[3]:m[3]}-${pad(mm)}-${pad(m[1])}`}return null}
function pAmt(s){s=String(s).trim();if(!s)return 0;let neg=/^-|\(|\bDB\b|\bD\b$/i.test(s);s=s.replace(/[^\d.,]/g,'');if(!s)return 0;
 const lc=s.lastIndexOf(','),ld=s.lastIndexOf('.');let dec='';if(lc>-1&&ld>-1)dec=lc>ld?',':'.';else{const sep=lc>-1?',':ld>-1?'.':'';if(sep&&s.length-s.lastIndexOf(sep)-1!==3)dec=sep}
 let n=dec?Number(s.split(dec).slice(0,-1).join('').replace(/[.,]/g,'')+'.'+s.split(dec).pop()):Number(s.replace(/[.,]/g,''));return(neg?-1:1)*Math.round(n||0)}
const RX=[[/gaji|payroll|salary/i,'in','Gaji'],[/bunga|interest/i,'in','Bunga'],[/bonus|thr/i,'in','Bonus'],[/claude|anthropic|spotify|netflix|youtube|google ?one|icloud|apple\.com|disney|vidio|canva|chatgpt|openai/i,'out','Langganan'],[/telkomsel|indosat|xl ?axiata|\bxl\b|tri\b|smartfren|by\.u|kuota|pulsa|paket data/i,'out','Pulsa & kuota'],[/pln|listrik|pdam|bpjs|indihome|first ?media|biznet|token/i,'out','Tagihan'],[/gofood|grabfood|shopeefood|resto|kopi|coffee|starbucks|mcd|kfc|makan|bakery/i,'out','Makan & minum'],[/gojek|goride|gocar|grab|maxim|krl|mrt|transjakarta|bensin|pertamina|shell|tol|parkir/i,'out','Transportasi'],[/tokopedia|shopee|lazada|blibli|indomaret|alfamart|superindo|hypermart|ikea|uniqlo/i,'out','Belanja'],[/apotek|klinik|rumah sakit|\brs\b|dokter|halodoc/i,'out','Kesehatan'],[/cinema|xxi|cgv|steam|playstation|tiket\.com|traveloka/i,'out','Hiburan']];
function guess(desc,dir){for(const[r,d,c]of RX)if(d===dir&&r.test(desc))return c;return'Lainnya'}
function ownMatch(desc,self){const d=desc.toLowerCase();const a=A.find(a=>a.id!==self&&a.name.replace(/\(.*\)/,'').trim().length>2&&d.includes(a.name.replace(/\(.*\)/,'').trim().toLowerCase()));return a?a.id:''}
function csvRows(t){const lines=t.split(/\r?\n/).filter(l=>l.trim()),cnt=ch=>lines.slice(0,20).reduce((s,l)=>s+l.split(ch).length,0),dl=[',',';','\t'].sort((a,b)=>cnt(b)-cnt(a))[0];
 return lines.map(l=>{const o=[];let c='',qt=false;for(let i=0;i<l.length;i++){const ch=l[i];if(ch==='"'){if(qt&&l[i+1]==='"'){c+='"';i++}else qt=!qt}else if(ch===dl&&!qt){o.push(c);c=''}else c+=ch}o.push(c);return o.map(x=>x.trim())})}
function localParse(text){const R=csvRows(text);let hi=R.findIndex(r=>r.some(c=>/tanggal|tgl|date/i.test(c))&&r.length>2);if(hi<0)return null;const h=R[hi].map(c=>c.toLowerCase()),f=re=>h.findIndex(c=>re.test(c));
 const di=f(/tanggal|tgl|date/),de=f(/keterangan|deskripsi|description|uraian|remark|detail|transaksi/),db=f(/debit|keluar|withdraw|^db$/),cr=f(/kredit|credit|masuk|deposit|^cr$/),am=f(/jumlah|nominal|amount|mutasi/),dc=f(/^(d\/k|db\/cr|tipe|type|jenis)$/);
 const out=[];R.slice(hi+1).forEach(r=>{const date=pDate(r[di]||'');if(!date)return;let v=0;
  if(db>-1||cr>-1){const d=Math.abs(pAmt(r[db]||'')),c=Math.abs(pAmt(r[cr]||''));v=c?c:-d}else if(am>-1){v=pAmt(r[am]);if(dc>-1&&/^(d|db|debit|keluar)/i.test(r[dc]||''))v=-Math.abs(v)}
  if(!v)return;const desc=(r[de]||'').slice(0,120),dir=v<0?'out':'in';out.push({date,desc,amount:Math.abs(v),dir,category:guess(desc,dir),transfer_account:''})});return{opening_balance:null,transactions:out}}

function b64(buf){let s='';const u=new Uint8Array(buf);for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)}
function asJSON(t){t=String(t||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/```$/,'').trim();try{return JSON.parse(t)}catch(e){const i=t.indexOf('{'),j=t.lastIndexOf('}');if(i>-1&&j>i)return JSON.parse(t.slice(i,j+1));throw e}}
function aiPrompt(acc,extra){const own=A.filter(a=>a.id!==acc.id).map(a=>a.name).join(', ')||'(tidak ada)';
 return `Ubah rekening koran / mutasi rekening Indonesia menjadi JSON. Rekening ini: "${acc.name}". Rekening & e-wallet lain milik pengguna: ${own}.
Kategori pengeluaran: ${CATS.out.join(', ')}. Kategori pemasukan: ${CATS.in.join(', ')}.
Aturan: satu objek per baris mutasi. amount = angka Rupiah positif tanpa desimal (perhatikan format 1,234,567.00 vs 1.234.567,00). dir "out" untuk debit/DB/keluar, "in" untuk kredit/CR/masuk. date "YYYY-MM-DD"; jika tahun tidak tertulis di baris, ambil dari periode di header. desc = keterangan singkat (maks 80 karakter, buang nomor referensi panjang). Abaikan baris saldo awal, saldo akhir, total, header, dan teks iklan. Jika transaksi adalah top up / transfer ke atau dari rekening milik pengguna yang disebut di atas, isi transfer_account dengan nama rekening itu persis, selain itu "". opening_balance = saldo awal periode jika tertulis, selain itu null.
Balas HANYA JSON: {"opening_balance":number|null,"transactions":[{"date":"","desc":"","amount":0,"dir":"out","category":"","transfer_account":""}]}
${extra||''}`}
let GKEY='',GMODEL='',GLIST=[];
async function pickModel(){if(GMODEL)return GMODEL;const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',{headers:{'x-goog-api-key':GKEY}});const j=await r.json();if(!r.ok)throw new Error((j.error&&j.error.message)||('HTTP '+r.status));
 const ok=(j.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>m.name.replace('models/',''));
 const ver=n=>parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/)||[])[1]||0),bad=/image|tts|audio|live|exp|thinking|embed|8b|robotics|computer/;
 const tier=n=>/flash/.test(n)&&!/lite/.test(n)?(/preview/.test(n)?1:0):/flash-lite/.test(n)?(/preview/.test(n)?3:2):/pro/.test(n)?4:5;
 GLIST=ok.filter(n=>/gemini/.test(n)&&!bad.test(n)).sort((x,y)=>tier(x)-tier(y)||ver(y)-ver(x)||x.length-y.length);
 if(CFG.geminiModel&&ok.includes(CFG.geminiModel))GLIST=[CFG.geminiModel,...GLIST.filter(n=>n!==CFG.geminiModel)];
 if(!GLIST.length)throw new Error('Tidak ada model Gemini yang tersedia untuk kunci ini');return GMODEL=GLIST[0]}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function gemOnce(m,parts){const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':GKEY},body:JSON.stringify({contents:[{role:'user',parts}],generationConfig:{responseMimeType:'application/json',temperature:0}})});
 const j=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(`${(j.error&&j.error.message)||('HTTP '+r.status)} (model ${m})`);e.busy=[429,500,503,504].includes(r.status)||/demand|overload|unavailable|exhausted/i.test(e.message);throw e}
 const t=((j.candidates||[])[0]?.content?.parts||[]).map(p=>p.text||'').join('');if(!t)throw new Error('Gemini tidak mengembalikan jawaban (model '+m+')');return t}
async function gem(parts){await pickModel();let last;const tries=GLIST.slice(0,4);
 for(let i=0;i<tries.length;i++){const m=tries[i];for(let k=0;k<2;k++){try{const t=await gemOnce(m,parts);GMODEL=m;return t}catch(e){last=e;if(!e.busy)throw e;$('#ist').textContent=`Model ${m} sedang sibuk, mencoba lagi…`;await sleep(k?6000:2500)}}
  if(tries[i+1])$('#ist').textContent=`Model ${m} sibuk, beralih ke ${tries[i+1]}…`}
 throw last}
async function ask(prompt,pdf){if(GKEY){const parts=[{text:prompt}];if(pdf)parts.push({inline_data:{mime_type:'application/pdf',data:pdf}});return gem(parts)}
 if(!model)throw new Error('Kunci API Gemini belum diisi (menu Anggota)');const r=await model.generateContent(pdf?[{text:prompt},{inlineData:{mimeType:'application/pdf',data:pdf}}]:prompt);return r.response.text()}
async function aiParse(text,acc,f){if(!model&&!GKEY)return null;let all=[],ob=null;const add=r=>{if(r&&Array.isArray(r.transactions))all=all.concat(r.transactions);if(r&&typeof r.opening_balance==='number'&&ob===null)ob=r.opening_balance};
 if(f&&/\.pdf$/i.test(f.name)&&!$('#ipass').value&&f.size<15e6){$('#ist').textContent='Gemini sedang membaca PDF… (bisa 10–60 detik)';
  add(asJSON(await ask(aiPrompt(acc,'Dokumen terlampir sebagai PDF.'),b64(await f.arrayBuffer()))));return{opening_balance:ob,transactions:all}}
 const head=text.slice(0,1500),chunks=[];let c='';text.split('\n').forEach(l=>{if(c.length+l.length>30000){chunks.push(c);c=''}c+=l+'\n'});if(c.trim())chunks.push(c);
 for(let i=0;i<chunks.length;i++){$('#ist').textContent=`Gemini sedang membaca rekening koran, bagian ${i+1}/${chunks.length}…`;
  add(asJSON(await ask(aiPrompt(acc,`${i?`Header dokumen (konteks tahun/periode):\n<<<\n${head}\n>>>\n`:''}Teks bagian ${i+1}/${chunks.length}:\n<<<\n${chunks[i]}\n>>>`))))}
 return{opening_balance:ob,transactions:all}}
const EXH=['tanggal','jenis','kategori','rekening','ke rekening','catatan','jumlah'];
function restoreExport(text){const R=csvRows(text.replace(/^﻿/,''));if(!R.length||R[0].map(c=>c.toLowerCase()).join('|')!==EXH.join('|'))return null;
 return()=>{const rows=R.slice(1).filter(r=>r.length>=7&&/^\d{4}-\d{2}-\d{2}$/.test(r[0]));const names=new Set();rows.forEach(r=>{[r[3],r[4]].forEach(n=>{if(n&&n!=='Tanpa rekening')names.add(n)})});
  $('#ist').textContent='';$('#iprev').innerHTML=`<div class="note"><b>File cadangan Dompetku terdeteksi.</b> ${rows.length} transaksi dan ${names.size} rekening (${[...names].map(esc).join(', ')||'-'}) akan dipulihkan. Rekening yang namanya sama dipakai ulang. Saldo awal rekening baru diisi 0, jadi sesuaikan setelahnya.</div><div class="acts"><button type="button" id="icancel">Batal</button><button type="button" class="go" id="irestore">Pulihkan ${rows.length} transaksi</button></div>`;
  $('#irestore').onclick=()=>{derive();const map={},L=[];names.forEach(n=>{const ex=A.find(a=>a.name.toLowerCase()===n.toLowerCase());if(ex)map[n]=ex.id;else{const a={kind:'acc',id:uid('a'),name:n.slice(0,40),type:/gopay|ovo|dana|shopeepay|linkaja/i.test(n)?'ewallet':/tunai|cash/i.test(n)?'cash':'bank',start:0,startDate:'',ts:Date.now()+L.length};map[n]=a.id;L.push(a)}});
   const ty={Pemasukan:'in',Pengeluaran:'out',Transfer:'tf'};rows.forEach((r,i)=>{const t=ty[r[1]]||(+r[6]<0?'out':'in'),amt=Math.abs(Math.round(+String(r[6]).replace(/[^\d.-]/g,'')||0));if(!amt)return;
    L.push({kind:'tx',id:uid(),type:t,amt,date:r[0],cat:t==='tf'?'Transfer':(r[2]||'Lainnya'),acc:map[r[3]]||'',to:t==='tf'?(map[r[4]]||''):'',note:(r[5]||'').slice(0,100),src:'restore',ts:Date.now()+i})});
   putMany(L);$('#iprev').innerHTML='';$('#ifile').value='';close();toast(`${L.filter(x=>x.kind==='tx').length} transaksi dipulihkan`)}}}
$('[data-p=imp]').addEventListener('submit',async e=>{e.preventDefault();derive();const acc=A.find(a=>a.id===$('#iacc').value);if(!acc){toast('Tambahkan rekening dulu');open('acc');return}
 const f=$('#ifile').files[0],pasted=$('#itext').value.trim();if(!f&&!pasted){toast('Pilih file atau tempel teks mutasi');return}
 const go=$('#igo');go.disabled=true;$('#iprev').innerHTML='';
 try{let text=pasted;if(f){$('#ist').textContent='Membuka file…';try{text=await fileText(f,$('#ipass').value)}catch(err){if(err&&err.name==='PasswordException'){$('#ipw').hidden=false;$('#ist').textContent=err.code===2?'Kata sandi salah, coba lagi.':'PDF ini dikunci. Isi kata sandinya lalu klik Baca lagi.';$('#ipass').focus();return}if(/\.pdf$/i.test(f.name)&&(GKEY||model)){console.warn('pdf.js',err);text=''}else throw err}}
  if((!text||text.trim().length<20)&&!(f&&/\.pdf$/i.test(f.name)&&(model||GKEY)&&!$('#ipass').value)){$('#ist').textContent='Tidak ada teks yang bisa dibaca dari file ini.';return}
  let res=null;const restored=text&&restoreExport(text);if(restored){restored();return}let aiErr='';try{res=await aiParse(text,acc,f)}catch(err){console.warn(err);const m=String(err&&err.message||err);aiErr=m.slice(0,300);if(/429|quota|RESOURCE_EXHAUSTED/i.test(m)){$('#ist').textContent='Kuota gratis Gemini sedang habis. Coba lagi beberapa menit lagi.';}res=null}
  if(!res||!res.transactions.length){const lp=localParse(text);if(lp&&lp.transactions.length)res=lp}
  if(!res||!res.transactions.length){$('#ist').textContent=(model?'Belum bisa mengenali transaksinya.':'Gemini belum aktif.')+(aiErr?' Pesan Gemini: '+aiErr:(model?' Gemini tidak menemukan transaksi di file ini.':''));return}
  preview(res,acc)}catch(err){$('#ist').textContent='Gagal membaca file: '+(err&&err.message||err)}finally{go.disabled=false}});

function preview(res,acc){IOPEN={ob:res.opening_balance,acc:acc.id};
 IMP=res.transactions.map(t=>{const date=pDate(t.date||'')||'',amt=Math.round(Math.abs(Number(t.amount)||0)),dir=t.dir==='in'?'in':'out',tfn=String(t.transfer_account||''),desc=String(t.desc||'').slice(0,120);
  let tf=tfn?(A.find(a=>a.id!==acc.id&&a.name.toLowerCase()===tfn.toLowerCase())||{}).id||'':'';if(!tf&&/top ?up|topup|trf|transfer/i.test(desc))tf=ownMatch(desc,acc.id);
  const type=tf?'tf':dir,cat=CATS[dir].includes(t.category)?t.category:guess(desc,dir);
  const dup=T.some(x=>x.date===date&&x.amt===amt&&(type==='tf'?x.type==='tf'&&[x.acc,x.to].includes(acc.id):x.type===dir&&x.acc===acc.id));
  return{on:!dup&&!!date&&amt>0,date,desc,amt,dir,type,cat,tf,dup}}).filter(t=>t.date&&t.amt>0);
 drawPrev()}
function drawPrev(){const acc=docs.get(IOPEN.acc),on=IMP.filter(r=>r.on),ins=on.filter(r=>r.type==='in').reduce((s,r)=>s+r.amt,0),outs=on.filter(r=>r.type==='out').reduce((s,r)=>s+r.amt,0),dups=IMP.filter(r=>r.dup).length,others=A.filter(a=>a.id!==acc.id);
 const dates=IMP.map(r=>r.date).sort();$('#ist').textContent='';
 $('#iprev').innerHTML=`<div class="note"><b>${IMP.length} transaksi ditemukan</b> (${dates[0]?pd(dates[0]).toLocaleDateString('id-ID'):''} – ${dates.length?pd(dates[dates.length-1]).toLocaleDateString('id-ID'):''}). Dipilih ${on.length}: masuk ${fmt(ins)}, keluar ${fmt(outs)}.${dups?` ${dups} kemungkinan sudah tercatat, tidak dicentang.`:''} Periksa kategori dan jenisnya, lalu simpan.</div>
 ${IOPEN.ob!=null?`<label style="display:flex;gap:10px;align-items:center;color:var(--ink);margin-top:12px"><input type="checkbox" id="iob" style="width:22px;height:22px;min-height:0" ${!acc.start?'checked':''}> Pakai saldo awal ${fmt(IOPEN.ob)} per ${dates[0]?pd(dates[0]).toLocaleDateString('id-ID'):''} sebagai saldo awal ${esc(acc.name)}</label>`:''}
 <div class="scroll"><table class="imt"><thead><tr><th><input type="checkbox" id="iall" ${on.length===IMP.length?'checked':''} aria-label="Pilih semua"></th><th>Tanggal</th><th>Keterangan</th><th>Jenis</th><th>Kategori / rekening</th><th style="text-align:right">Jumlah</th></tr></thead><tbody>
 ${IMP.map((r,i)=>`<tr class="${r.dup?'dup':''}" data-i="${i}"><td><input type="checkbox" data-k="on" ${r.on?'checked':''} aria-label="Pilih"></td><td style="white-space:nowrap">${pd(r.date).toLocaleDateString('id-ID',{day:'numeric',month:'short'})}</td><td class="d" title="${esc(r.desc)}">${esc(r.desc)}${r.dup?' <span class="tag">sudah ada?</span>':''}</td>
 <td><select data-k="type"><option value="out"${r.type==='out'?' selected':''}>Keluar</option><option value="in"${r.type==='in'?' selected':''}>Masuk</option>${others.length?`<option value="tf"${r.type==='tf'?' selected':''}>Transfer</option>`:''}</select></td>
 <td>${r.type==='tf'?`<select data-k="tf">${others.map(a=>`<option value="${esc(a.id)}"${a.id===r.tf?' selected':''}>${r.dir==='out'?'ke ':'dari '}${esc(a.name)}</option>`).join('')}</select>`:`<select data-k="cat">${CATS[r.type].map(c=>`<option${c===r.cat?' selected':''}>${esc(c)}</option>`).join('')}</select>`}</td>
 <td class="n">${r.type==='out'||(r.type==='tf'&&r.dir==='out')?'−':'+'}${fmt(r.amt)}</td></tr>`).join('')}</tbody></table></div>
 <div class="acts"><button type="button" id="icancel">Batal</button><button type="button" class="go" id="isave">Simpan ${on.length} transaksi</button></div>`}
$('#iprev').addEventListener('change',e=>{if(e.target.id==='iall'){IMP.forEach(r=>r.on=e.target.checked);drawPrev();return}if(e.target.id==='iob')return;const tr=e.target.closest('[data-i]');if(!tr)return;const r=IMP[+tr.dataset.i],k=e.target.dataset.k;
 if(k==='on')r.on=e.target.checked;if(k==='cat')r.cat=e.target.value;if(k==='tf')r.tf=e.target.value;
 if(k==='type'){r.type=e.target.value;if(r.type!=='tf'){r.dir=r.type;if(!CATS[r.dir].includes(r.cat))r.cat=guess(r.desc,r.dir)}else if(!r.tf)r.tf=(A.find(a=>a.id!==IOPEN.acc)||{}).id||''}drawPrev()});
$('#iprev').addEventListener('click',e=>{if(e.target.id==='icancel'){IMP=[];$('#iprev').innerHTML='';$('#ist').textContent=''}
 if(e.target.id==='isave'){const a=IOPEN.acc,ts=Date.now(),L=IMP.filter(r=>r.on).map((r,i)=>{const t={kind:'tx',id:uid(),amt:r.amt,date:r.date,note:r.desc,src:'import',ts:ts+i};
   if(r.type==='tf'){t.type='tf';t.cat='Transfer';if(r.dir==='out'){t.acc=a;t.to=r.tf}else{t.acc=r.tf;t.to=a}}else{t.type=r.type;t.cat=r.cat;t.acc=a}return t});
  const ob=$('#iob');if(ob&&ob.checked){const acc=docs.get(a),d=IMP.map(r=>r.date).sort()[0];L.push({...acc,start:IOPEN.ob,startDate:d})}
  if(!L.length){toast('Tidak ada yang dipilih');return}const last=IMP.filter(r=>r.on).map(r=>r.date).sort().pop();if(last){anchor=pd(last);per='month'}
  putMany(L);IMP=[];$('#iprev').innerHTML='';$('#ifile').value='';$('#itext').value='';ibuf=null;close();toast(`${L.filter(x=>x.kind==='tx').length} transaksi diimpor`)}});

/* ---------- anggota (admin) ---------- */
async function loadMembers(){const box=$('#mlist');box.innerHTML='<p class="muted">Memuat…</p>';
 try{const s=await getDocs(collection(fdb,'allowlist'));const rows=[`<div class="sub"><div><div class="n">${esc(ADMIN)}</div><div class="muted">Admin</div></div><span></span><span></span></div>`];
  s.forEach(d=>{if(d.id===ADMIN)return;const v=d.data()||{};rows.push(`<div class="sub"><div><div class="n">${esc(d.id)}</div><div class="muted">${v.added?'ditambahkan '+esc(v.added):''}</div></div><span></span><button type="button" class="chip" data-rm="${esc(d.id)}">Hapus</button></div>`)});
  box.innerHTML=rows.join('')+`<p class="muted">${s.size} anggota terdaftar (maks. yang disarankan 50).</p>`}catch(e){box.innerHTML=`<p class="muted">Gagal memuat daftar (${esc(e.code||e)}). Pastikan email admin di config.js dan firestore.rules sama.</p>`}}
$('[data-p=mem]').addEventListener('submit',async e=>{e.preventDefault();const m=$('#memail').value.trim().toLowerCase();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)){toast('Email tidak valid');return}
 try{await setDoc(doc(fdb,'allowlist',m),{added:ymd(new Date())});$('#memail').value='';toast(m+' ditambahkan');loadMembers()}catch(err){toast('Gagal: '+(err.code||err))}});
$('#mlist').addEventListener('click',async e=>{const b=e.target.closest('[data-rm]');if(!b)return;if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='Yakin?';setTimeout(()=>{b.dataset.armed='';b.textContent='Hapus'},3000);return}
 try{await deleteDoc(doc(fdb,'allowlist',b.dataset.rm));toast('Akses dicabut. Datanya tetap tersimpan');loadMembers()}catch(err){toast('Gagal: '+(err.code||err))}});


/* ---------- kunci Gemini (disimpan di Firestore: settings/gemini) ---------- */
{const f=$('[data-p=mem]'),box=document.createElement('div');box.innerHTML=`<hr style="border:0;border-top:1px solid var(--line);margin:22px 0 6px"><label for="gkey">Kunci API Gemini (Google AI Studio)</label><div style="display:flex;gap:8px"><input id="gkey" type="password" autocomplete="off" placeholder="AIza…"><button type="button" id="gsave" style="flex:none">Simpan</button></div><p class="muted" id="gstat">Dipakai semua anggota untuk membaca rekening koran. Hanya anggota yang login yang bisa membacanya.</p>`;f.appendChild(box);
 $('#gsave').addEventListener('click',async()=>{const k=$('#gkey').value.trim();try{await setDoc(doc(fdb,'settings','gemini'),{key:k,updated:ymd(new Date())});GKEY=k;GMODEL='';$('#gkey').value='';
  if(!k){$('#gstat').textContent='Kunci dihapus.';return}$('#gstat').textContent='Mengecek kunci…';try{$('#gstat').textContent='Kunci tersimpan dan berfungsi. Model: '+await pickModel()}catch(e){$('#gstat').textContent='Kunci tersimpan, tapi Gemini menolak: '+e.message}}catch(e){$('#gstat').textContent='Gagal menyimpan ('+(e.code||e.message)+'). Pastikan firestore.rules terbaru sudah di-Publish.'}})}
async function loadKey(){try{const d=await getDoc(doc(fdb,'settings','gemini'));GKEY=d.exists()&&d.data().key||'';GMODEL=''}catch(e){console.warn('settings/gemini',e)}}
/* ---------- login & boot ---------- */
let unsub=null;
function gate(mode,email){$('#gate').hidden=!mode;if(!mode)return;
 const msg=$('#gmsg'),btn=$('#gin'),sm=$('#gsm');
 if(mode==='login'){msg.textContent='Catatan keuangan pribadi untuk keluarga dan teman. Masuk dengan akun Google yang sudah didaftarkan.';btn.hidden=false;btn.querySelector('span').textContent='Masuk dengan Google';sm.textContent='Datamu hanya bisa dibuka olehmu.'}
 if(mode==='denied'){msg.textContent=`Akun ${email} belum terdaftar. Minta admin menambahkan email ini, lalu coba lagi.`;btn.hidden=false;btn.querySelector('span').textContent='Ganti akun Google';sm.textContent=''}
 if(mode==='wait'){msg.textContent='Memeriksa akun…';btn.hidden=true;sm.textContent=''}}
$('#gin').addEventListener('click',async()=>{try{if(auth.currentUser)await signOut(auth);const p=new GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});await signInWithPopup(auth,p)}catch(e){if(e.code!=='auth/popup-closed-by-user'&&e.code!=='auth/cancelled-popup-request')$('#gsm').textContent='Gagal masuk: '+(e.code||e.message)}});
$('#out').addEventListener('click',()=>signOut(auth));
render();gate('wait');
onAuthStateChanged(auth,async u=>{if(unsub){unsub();unsub=null}col=null;docs.clear();
 if(!u){gate('login');return}gate('wait');const email=String(u.email||'').toLowerCase(),isAdmin=email===ADMIN;let ok=isAdmin;
 if(!ok){try{ok=(await getDoc(doc(fdb,'allowlist',email))).exists()}catch(e){ok=false}}
 if(!ok){gate('denied',email);return}
 gate(null);$('#memBtn').hidden=!isAdmin;loadKey();$('#who').textContent=email;status('Memuat data…');
 col=collection(fdb,'users',u.uid,'items');
 unsub=onSnapshot(col,{includeMetadataChanges:true},s=>{docs.clear();s.forEach(d=>docs.set(d.id,{...d.data(),id:d.id}));
   status(s.metadata.fromCache?'Offline: perubahan akan tersinkron saat online':s.metadata.hasPendingWrites?'Menyimpan…':'Tersinkron ke akunmu');render()},
  e=>{console.error(e);status('Gagal memuat data ('+e.code+')')})});
