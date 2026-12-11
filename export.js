/* Exportar painéis e gráficos como imagem PNG.
   Desenha direto em canvas a partir dos dados já analisados (inclui o zero e a unidade escolhidos), sem bibliotecas.
   Depende de app.js (sensors, loadCell, cursoView, celulaView, cursoImp, celulaImp, fmt, fmtS, axisFmt, thin). */
(function(){
'use strict';
const FONT='"Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif',MONO='Menlo,Consolas,"Courier New",monospace';
const C={bg:'#06101d',surface:'#0d1b30',surface2:'#0a1626',border:'#1f3149',border2:'#2c4260',text:'#eef4ff',text2:'#b4c4da',muted:'#93a7c2',faint:'#7189a8',yellow:'#f4d338',ink:'#101923'};
const S=2;   // escala: imagem nítida em telas de alta densidade

/* ───────── utilidades de desenho ───────── */
function make(w,h){const c=document.createElement('canvas');c.width=Math.round(w*S);c.height=Math.round(h*S);const x=c.getContext('2d');x.scale(S,S);x.fillStyle=C.bg;x.fillRect(0,0,w,h);return [c,x];}
function rr(x,a,b,w,h,r){r=Math.min(r,w/2,h/2);x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath();}
function hexA(hex,a){const n=parseInt(hex.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;}
function T(x,s,px,py,{f=FONT,size=14,weight=400,color=C.text,align='left',max,italic=false}={}){
 x.font=`${italic?'italic ':''}${weight} ${size}px ${f}`;x.fillStyle=color;x.textAlign=align;x.textBaseline='alphabetic';
 let t=String(s);if(max&&x.measureText(t).width>max){while(t.length>1&&x.measureText(t+'…').width>max)t=t.slice(0,-1);t+='…';}
 x.fillText(t,px,py);return x.measureText(t).width;
}
function line(x,x1,y1,x2,y2,color,w=1,dash=null){x.save();x.strokeStyle=color;x.lineWidth=w;if(dash)x.setLineDash(dash);x.beginPath();x.moveTo(x1,y1);x.lineTo(x2,y2);x.stroke();x.restore();}
const stampText=()=>new Date().toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});

/* ───────── gráfico (mesma geometria do gráfico da página) ───────── */
function chart(x,ox,oy,w,h,points,sensor,data,signed,mean){
 const L=52,R=14,T0=8,B=30;let xmin=data.xMin,xmax=data.xMax,ymin=Infinity,ymax=-Infinity;
 for(const p of points){ymin=Math.min(ymin,p.y);ymax=Math.max(ymax,p.y);}
 const pad=(ymax-ymin)*.14||Math.max(Math.abs(ymin)*.08,1);ymin-=pad;ymax+=pad;if(xmin===xmax){xmin-=.5;xmax+=.5;}
 const X=v=>ox+L+(v-xmin)/(xmax-xmin)*(w-L-R),Y=v=>oy+T0+(ymax-v)/(ymax-ymin)*(h-T0-B);
 for(let k=0;k<4;k++){const v=ymin+(ymax-ymin)*k/3,yp=Y(v);line(x,ox+L,yp,ox+w-R,yp,'#1d2f48',1,[3,5]);T(x,axisFmt(v),ox+L-9,yp+4,{size:11,color:'#8aa1bf',align:'right'});}
 const xt=5;for(let k=0;k<xt;k++){const v=xmin+(xmax-xmin)*k/(xt-1);T(x,axisFmt(v),X(v),oy+h-8,{size:11,color:'#8aa1bf',align:k===0?'left':k===xt-1?'right':'center'});}
 if(signed&&ymin<0&&ymax>0){line(x,ox+L,Y(0),ox+w-R,Y(0),'rgba(232,242,255,.55)',1);T(x,'zero',ox+w-R,Y(0)-5,{f:MONO,size:10,color:'#c9d7ea',align:'right',weight:500});}
 if(Number.isFinite(mean))line(x,ox+L,Y(mean),ox+w-R,Y(mean),hexA(sensor.color,.35),1,[2,4]);
 const segs=[];let seg=[];for(const p of points){if(seg.length&&p.row!==seg[seg.length-1].row+1){segs.push(seg);seg=[];}seg.push(p);}if(seg.length)segs.push(seg);
 x.save();x.beginPath();x.rect(ox+L-2,oy,w-L-R+4,h-B+4);x.clip();x.strokeStyle=sensor.color;x.fillStyle=sensor.color;x.lineWidth=2;x.lineJoin='round';
 for(const s of segs){const sm=thin(s,Math.max(4,Math.floor(700*s.length/points.length)));
  if(sm.length===1){x.beginPath();x.arc(X(sm[0].x),Y(sm[0].y),2.2,0,7);x.fill();}
  else{x.beginPath();sm.forEach((p,i)=>i?x.lineTo(X(p.x),Y(p.y)):x.moveTo(X(p.x),Y(p.y)));x.stroke();}}
 x.restore();
}

/* ───────── cartão de sensor ───────── */
const cardHeight=ch=>ch+236;
function card(x,ox,oy,w,sensor,d,data,o){
 const st=d.stats,unit=data.unitLabel,signed=d.zero!=null,f=signed?fmtS:fmt,pad=24,H=cardHeight(o.chartH);
 rr(x,ox,oy,w,H,12);x.fillStyle=C.surface;x.fill();
 x.save();rr(x,ox,oy,w,H,12);x.clip();x.fillStyle=sensor.color;x.fillRect(ox,oy,w,3);x.restore();
 rr(x,ox+.5,oy+.5,w-1,H-1,12);x.strokeStyle=C.border;x.lineWidth=1;x.stroke();
 // cabeçalho
 rr(x,ox+pad,oy+22,46,36,7);x.fillStyle=hexA(sensor.color,.13);x.fill();x.strokeStyle=hexA(sensor.color,.42);x.stroke();
 T(x,sensor.code,ox+pad+23,oy+46,{f:MONO,size:15,weight:700,color:sensor.color,align:'center'});
 const hx=ox+pad+62;T(x,sensor.name,hx,oy+39,{size:19,weight:620,max:w-pad-62-pad});
 T(x,`${o.kind} · ${unit==='bruto'?'leitura bruta':unit}${signed?` · zero em ${fmt(d.zero)} ${unit}`:''}`,hx,oy+57,{f:MONO,size:12,color:C.muted,max:w-pad-62-pad});
 // indicadores
 const cw=(w-2*pad)/3;
 [['Média',st.mean],['Máximo registrado',st.max],['Mínimo registrado',st.min]].forEach(([lab,v],i)=>{
  const cx=ox+pad+i*cw+(i?14:0),mw=cw-(i?14:0)-12;if(i)line(x,ox+pad+i*cw,oy+74,ox+pad+i*cw,oy+132,C.border);
  T(x,lab,cx,oy+90,{size:12,color:C.muted,max:mw});
  const val=f(v),u=unit==='bruto'?'':unit;let size=30;
  for(;size>17;size-=1){x.font=`600 ${size}px ${FONT}`;if(x.measureText(val).width+(u?x.measureText(' '+u).width*.45+6:0)<=mw)break;}
  const vw=T(x,val,cx,oy+124,{size,weight:600});if(u)T(x,u,cx+vw+5,oy+124,{size:13,color:'#8299b7',max:mw-vw-5});});
 // faixa média entre mínimo e máximo
 if(st.max>st.min){const bx=ox+pad,bw=w-2*pad,by=oy+142;rr(x,bx,by,bw,6,3);x.fillStyle='#16263d';x.fill();
  const g=x.createLinearGradient(bx,0,bx+bw,0);g.addColorStop(0,hexA(sensor.color,.25));g.addColorStop(1,sensor.color);rr(x,bx,by,bw,6,3);x.fillStyle=g;x.fill();
  const mx=bx+Math.min(1,Math.max(0,(st.mean-st.min)/(st.max-st.min)))*bw;rr(x,mx-1.5,by-4,3,14,1.5);x.fillStyle='#fff';x.fill();x.strokeStyle=C.surface;x.lineWidth=2;x.stroke();}
 // gráfico
 T(x,(unit==='bruto'?'LEITURA BRUTA':`${o.axis.toUpperCase()} (${unit.toUpperCase()})`)+(signed?' · RELATIVO AO ZERO':''),ox+pad,oy+176,{f:MONO,size:11,color:C.faint});
 T(x,(data.xLabel||'Tempo').toUpperCase(),ox+w-pad,oy+176,{f:MONO,size:11,color:C.faint,align:'right'});
 if(d.points.length)chart(x,ox+14,oy+184,w-28,o.chartH,d.points,sensor,data,signed,st.mean);
 else T(x,'Sem leituras válidas neste sensor',ox+w/2,oy+184+o.chartH/2,{size:15,color:'#7f97b7',align:'center'});
 // rodapé
 const fy=oy+184+o.chartH+8;line(x,ox,fy,ox+w,fy,C.border);
 const nw=T(x,fmt(st.n),ox+pad,fy+27,{size:13,weight:700,color:'#c4d6ec'});T(x,' leituras válidas',ox+pad+nw,fy+27,{size:13,color:'#8fa6c3'});
 T(x,`${fmt(d.invalid)} desconsideradas`,ox+w-pad,fy+27,{size:13,color:'#8fa6c3',align:'right'});
 return H;
}

/* ───────── blocos do painel ───────── */
function header(x,W,logo,{crumb,title,sub}){
 for(let i=0;i*12<W;i++){x.fillStyle=i%2?C.bg:C.yellow;x.fillRect(i*12,0,12,6);}
 const M=48;let bx=M;
 if(logo){x.drawImage(logo,M,26,52*logo.width/logo.height,52);bx=M+52*logo.width/logo.height+14;}
 const cw=T(x,'CHEETAH',bx,50,{size:22,weight:800,color:C.yellow});T(x,' RACING',bx+cw,50,{size:22,weight:600});
 T(x,'AQUISIÇÃO DE DADOS',bx,70,{f:MONO,size:11,color:C.muted});
 T(x,'Gerado em '+stampText(),W-M,50,{f:MONO,size:12,color:C.muted,align:'right'});
 T(x,crumb.toUpperCase(),M,128,{f:MONO,size:12,weight:600,color:C.yellow});
 T(x,title,M,168,{size:38,weight:750,max:W-2*M});
 T(x,sub,M,198,{size:16,color:C.muted,max:W-2*M});
 return 224;
}
function tile(x,ox,oy,w,h,label,value,unit){
 rr(x,ox,oy,w,h,12);x.fillStyle=C.surface;x.fill();rr(x,ox+.5,oy+.5,w-1,h-1,12);x.strokeStyle=C.border;x.lineWidth=1;x.stroke();
 T(x,label.toUpperCase(),ox+18,oy+30,{f:MONO,size:11,color:C.muted,max:w-36});
 const vw=T(x,value,ox+18,oy+h-26,{size:32,weight:650,max:w-36});if(unit)T(x,unit,ox+18+vw+6,oy+h-26,{size:14,color:C.muted});
}
function kpis(view){
 const valid=view.series.reduce((n,d)=>n+(d.stats?d.stats.n:0),0),invalid=view.series.reduce((n,d)=>n+d.invalid,0);
 const dur=view.xMax>=view.xMin?view.xMax-view.xMin:null,u=view.xSuffix==='amostra'?'amostras':view.xSuffix==='(tempo)'?'':view.xSuffix;
 return [[view.xSuffix==='amostra'?'Extensão':'Duração',dur==null?'—':fmt(dur),u],['Amostras',fmt(view.total),''],['Leituras válidas',fmt(valid),''],['Desconsideradas',fmt(invalid),'']];
}
function car(x,ox,oy,w,h,view){
 rr(x,ox,oy,w,h,12);x.fillStyle=C.surface;x.fill();rr(x,ox+.5,oy+.5,w-1,h-1,12);x.strokeStyle=C.border;x.lineWidth=1;x.stroke();
 T(x,(view.relative?'CURSO MÉDIO · RELATIVO AO ZERO':'CURSO MÉDIO POR RODA'),ox+18,oy+30,{f:MONO,size:11,weight:600,color:C.faint,max:w-36});
 const sc=(h-56)/250,cx=ox+(w-220*sc)/2,cy=oy+46;x.save();x.translate(cx,cy);x.scale(sc,sc);
 T(x,'FRENTE',110,22,{f:MONO,size:10,weight:600,color:C.faint,align:'center'});
 line(x,86,89,134,89,'#22364f',2,[4,5]);line(x,86,201,134,201,'#22364f',2,[4,5]);
 const body=new Path2D('M96 34h28l8 26 4 22v100l-4 24-8 20h-28l-8-20-4-24V82l4-22z');x.fillStyle=C.surface2;x.fill(body);x.strokeStyle='#2a4161';x.lineWidth=1.5;x.stroke(body);
 const pos=[[64,58],[134,58],[64,170],[134,170]],peak=Math.max(1e-9,...view.series.map(d=>d.stats?Math.max(Math.abs(d.stats.max),Math.abs(d.stats.min)):0));
 sensors.forEach((s,i)=>{const [wx,wy]=pos[i],d=view.series[i],st=d.stats,left=i%2===0,f=d.zero!=null?fmtS:fmt;
  rr(x,wx,wy,22,62,6);x.fillStyle=C.surface2;x.fill();x.globalAlpha=st?1:.45;x.strokeStyle=s.color;x.lineWidth=2;x.stroke();x.globalAlpha=1;
  if(st){const fh=Math.max(4,Math.min(1,Math.abs(st.mean)/peak)*50);rr(x,wx+3,wy+58-fh,16,fh,3);x.fillStyle=s.color;x.globalAlpha=.9;x.fill();x.globalAlpha=1;}
  const tx=left?wx-8:wx+30,al=left?'right':'left';T(x,s.code,tx,wy+24,{f:MONO,size:13,weight:700,color:s.color,align:al});T(x,st?f(st.mean):'—',tx,wy+44,{size:15,weight:650,align:al});});
 x.restore();
}
function footer(x,W,y){
 line(x,48,y,W-48,y,C.border);
 T(x,'CHEETAH RACING / AQUISIÇÃO DE DADOS',48,y+34,{f:MONO,size:11,color:C.faint});T(x,'Race like a Cheetah',W-48,y+34,{size:12,color:C.faint,align:'right',italic:true});
}
const subLine=(view,extra)=>[view.name,view.demo?'dados simulados':null,`${fmt(view.total)} amostras`,extra].filter(Boolean).join(' · ');

/* ───────── montagem das imagens ───────── */
function panelCurso(view,logo){
 const W=1600,M=48,G=20,CH=230,cw=(W-2*M-G)/2,rowH=272,ch=cardHeight(CH),HH=224;
 const H=HH+8+rowH+56+2*ch+G+70;const [c,x]=make(W,H);
 header(x,W,logo,{crumb:'Suspensão / Sensor de curso',title:'Sensor de curso',sub:subLine(view,`4 canais · ${view.unitLabel}${view.relative?' · relativo ao zero':''}`)});
 let y=HH+8;car(x,M,y,360,rowH,view);
 const f=view.relative?fmtS:fmt,maxs=view.series.map(d=>d.stats?.max).filter(v=>v!=null),mins=view.series.map(d=>d.stats?.min).filter(v=>v!=null);
 const list=[...kpis(view),['Curso máximo (todos)',maxs.length?f(Math.max(...maxs)):'—',view.unitLabel],['Curso mínimo (todos)',mins.length?f(Math.min(...mins)):'—',view.unitLabel]];
 const tw=(W-2*M-360-G-32)/3,th=(rowH-16)/2;list.forEach((k,i)=>tile(x,M+360+G+(i%3)*(tw+16),y+Math.floor(i/3)*(th+16),tw,th,...k));
 y+=rowH+38;x.fillStyle=C.yellow;x.fillRect(M,y-9,22,3);T(x,'ANÁLISE POR SENSOR',M+34,y,{f:MONO,size:12,weight:600,color:C.text2});y+=18;
 sensors.forEach((s,i)=>card(x,M+(i%2)*(cw+G),y+Math.floor(i/2)*(ch+G),cw,s,view.series[i],view,{kind:'Sensor de curso',axis:'Curso',chartH:CH}));
 footer(x,W,H-58);return c;
}
function panelCelula(view,logo){
 const W=1600,M=48,G=16,CH=340,ch=cardHeight(CH),HH=224,th=116;const H=HH+8+th+28+ch+70;const [c,x]=make(W,H);
 header(x,W,logo,{crumb:'Suspensão / Célula de carga',title:'Célula de carga',sub:subLine(view,`1 canal · ${view.unitLabel}`)});
 const tw=(W-2*M-3*G)/4;kpis(view).forEach((k,i)=>tile(x,M+i*(tw+G),HH+8,tw,th,...k));
 card(x,M,HH+8+th+28,W-2*M,loadCell,view.series[0],view,{kind:'Célula de carga',axis:'Carga',chartH:CH});
 footer(x,W,H-58);return c;
}
function singleCard(kind,view,sensor,d,logo){
 const W=960,M=28,CH=kind==='celula'?300:240,ch=cardHeight(CH),H=64+ch+60;const [c,x]=make(W,H);
 for(let i=0;i*12<W;i++){x.fillStyle=i%2?C.bg:C.yellow;x.fillRect(i*12,0,12,5);}
 let bx=M;if(logo){x.drawImage(logo,M,16,30*logo.width/logo.height,30);bx=M+30*logo.width/logo.height+10;}
 const cw=T(x,'CHEETAH',bx,38,{size:17,weight:800,color:C.yellow});T(x,' RACING',bx+cw,38,{size:17,weight:600});
 T(x,stampText(),W-M,38,{f:MONO,size:12,color:C.muted,align:'right'});
 card(x,M,60,W-2*M,sensor,d,view,{kind:kind==='celula'?'Célula de carga':'Sensor de curso',axis:kind==='celula'?'Carga':'Curso',chartH:CH});
 T(x,subLine(view,''),M,60+ch+34,{f:MONO,size:11,color:C.faint,max:W-2*M});return c;
}

/* ───────── salvar ───────── */
const loadLogo=()=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src='logo.png';});
const toBlob=c=>new Promise((ok,no)=>{try{c.toBlob(b=>b?ok(b):no(Error('Falha ao gerar a imagem.')),'image/png');}catch(e){no(e);}});
async function save(blob,name){
 const file=new File([blob],name,{type:'image/png'});
 if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[file]})){   // celular: abre "Salvar imagem" / compartilhar
  try{await navigator.share({files:[file],title:'Cheetah Racing'});return 'share';}catch(e){if(e.name==='AbortError')return 'cancel';}
 }
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);return 'download';
}
const slug=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
async function run(kind,idx){
 const imp=kind==='curso'?cursoImp:celulaImp,view=kind==='curso'?cursoView(imp.current):celulaView(imp.current);
 if(!view){imp.message('Importe um arquivo ou abra a demonstração antes de salvar a imagem.',true);return;}
 const t=new Date(),p2=n=>String(n).padStart(2,'0'),stamp=`${t.getFullYear()}${p2(t.getMonth()+1)}${p2(t.getDate())}-${p2(t.getHours())}${p2(t.getMinutes())}`;
 const sensor=kind==='curso'?sensors[idx??0]:loadCell,base=kind==='curso'?'sensor-de-curso':'celula-de-carga';
 const name=`cheetah-${base}${idx!=null?'-'+sensor.code.toLowerCase():''}-${stamp}.png`;
 const build=logo=>idx!=null?singleCard(kind,view,sensor,view.series[kind==='curso'?idx:0],logo):kind==='curso'?panelCurso(view,logo):panelCelula(view,logo);
 try{
  let logo=await loadLogo(),blob;
  try{blob=await toBlob(build(logo));}catch(e){blob=await toBlob(build(null));}   // abrindo o arquivo direto do disco, o navegador bloqueia o logo: gera sem ele
  const how=await save(blob,name);
  if(how!=='cancel')imp.message(how==='share'?'Imagem pronta: escolha “Salvar imagem” no menu de compartilhamento.':`Imagem salva: ${name}`);
 }catch(e){imp.message('Não foi possível gerar a imagem: '+e.message,true);}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-export]');if(!b||b.disabled)return;const [kind,i]=b.dataset.export.split(':');run(kind,i==null?null:Number(i));});
})();
