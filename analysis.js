(function(root){
'use strict';
function parseRows(text,delimiter){
 const rows=[];let row=[],field='',quoted=false,closed=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;}
  else if(c===delimiter){row.push(field.trim());field='';closed=false;}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field.trim());if(row.some(v=>v!==''))rows.push(row);row=[];field='';closed=false;}
  else if(c==='"'){if(field.trim()||closed)throw Error('Aspas inválidas no CSV. Confira o arquivo.');field='';quoted=true;}
  else {if(closed&&!/\s/.test(c))throw Error('Há texto após uma coluna entre aspas. Confira o CSV.');field+=c;}
 }
 if(quoted)throw Error('O CSV contém aspas sem fechamento.');
 row.push(field.trim());if(row.some(v=>v!==''))rows.push(row);return rows;
}
function parseCSV(text,minCols=4,opts={}){
 if(opts.lenient){try{return parseCSV(text,minCols,{...opts,lenient:false});}catch(e){if(!/aspas|entre aspas/i.test(e.message))throw e;return parseCSV(text.replace(/"/g,''),minCols,{...opts,lenient:false});}}   // TXT: aspas soltas são ignoradas
 text=text.replace(/^\uFEFF/,'');if(!text.trim())throw Error('O arquivo está vazio.');
 let first='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"')quoted=!quoted;if(!quoted&&(c==='\r'||c==='\n'))break;first+=c;}
 let delimiter=',',score=-1;for(const d of [',',';','\t']){const n=parseRows(first,d)[0]?.length||0;if(n>score){score=n;delimiter=d;}}
 if(opts.spaces&&score<2&&/\S[ \t]+\S/.test(first)){text=text.replace(/[ \t]+/g,' ');delimiter=' ';}   // .txt exportado com colunas separadas por espaços
 return parseTable(parseRows(text,delimiter),minCols,delimiter,'CSV');
}
/* Valida uma tabela (cabeçalho + linhas) vinda de texto ou de planilha. */
function parseTable(rows,minCols=4,delimiter=',',label='CSV'){
 rows=rows.map(r=>r.slice());if(rows.length<2)throw Error(`${label==='CSV'?'O CSV':'A aba'} precisa de um cabeçalho e pelo menos uma linha de dados.`);
 const headers=rows.shift();if(headers.length<minCols)throw Error(minCols>=4?'São necessárias pelo menos quatro colunas: uma para cada sensor.':`${label==='CSV'?'O CSV':'A aba'} precisa ter pelo menos uma coluna de valores.${label==='CSV'?' Confira o separador.':''}`);
 if(headers.some(h=>!h)||new Set(headers).size!==headers.length)throw Error('Use um nome único e não vazio para cada coluna.');
 if(rows.some(r=>r.length!==headers.length))throw Error(label==='CSV'?'Há linhas com quantidade de colunas diferente do cabeçalho. Verifique o separador e as vírgulas decimais.':'Há linhas com quantidade de colunas diferente do cabeçalho.');
 return {headers,rows,delimiter};
}
/* Linhas de uma aba do Excel → tabela: recorta as colunas do cabeçalho e completa células vazias. */
function tableFromSheet(rows,minCols=4){
 if(!rows.length)throw Error('A aba está vazia.');
 const head=rows[0];let a=0,b=head.length-1;while(a<=b&&!head[a])a++;while(b>=a&&!head[b])b--;
 if(a>b)throw Error('A primeira linha da aba precisa ter os nomes das colunas.');
 return parseTable(rows.map(r=>Array.from({length:b-a+1},(_,i)=>(r[a+i]??'').toString().trim())),minCols,',','aba');
}
function number(value){if(value==null||String(value).trim()==='')return null;const s=String(value).trim().replace(',','.');if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s))return null;const n=Number(s);return Number.isFinite(n)?n:null;}
function stats(values){
 if(!values.length)return null;let mean=0,min=Infinity,max=-Infinity;
 values.forEach((x,i)=>{mean+=(x-mean)/(i+1);min=Math.min(min,x);max=Math.max(max,x);});
 if(!Number.isFinite(mean))throw Error('Valores numéricos muito grandes para calcular com segurança. Verifique as unidades.');
 return {n:values.length,mean,min,max};
}
function thin(points,limit=700){if(points.length<=limit)return points;const out=[points[0]],size=Math.ceil((points.length-2)/Math.floor((limit-2)/2));for(let i=1;i<points.length-1;i+=size){let lo=i,hi=i;for(let j=i;j<Math.min(i+size,points.length-1);j++){if(points[j].y<points[lo].y)lo=j;if(points[j].y>points[hi].y)hi=j;}for(const k of [...new Set([lo,hi])].sort((a,b)=>a-b))out.push(points[k]);}out.push(points[points.length-1]);return out;}
/* Calibração do sensor de curso (planilha de interpolação): leitura bruta de 12 bits (ADC) por posição, de 0 a 80 mm.
   Cada sensor tem a sua própria tabela; a leitura diminui conforme o curso aumenta. */
const CALIBRATION={
 mm:[0,10,20,30,40,50,60,70,80],
 raw:{
  DE:[4095,3620,2920,2360,1880,1310,760,340,0],
  DD:[4095,3720,3030,2330,1810,1250,690,180,0],
  TE:[4095,3640,2970,2420,1840,1240,720,160,0],
  TD:[4095,3650,2950,2410,1860,1330,790,280,0]}};
/* Converte uma leitura bruta em mm por interpolação linear entre os dois pontos vizinhos da tabela.
   Fora da faixa da tabela, o resultado é limitado a 0 mm (leitura máxima) ou 80 mm (leitura zero). */
function rawToMm(code,raw){
 const r=CALIBRATION.raw[code],m=CALIBRATION.mm;if(!r||!Number.isFinite(raw))return null;
 if(raw>=r[0])return m[0];if(raw<=r[r.length-1])return m[m.length-1];
 let i=0;while(raw<r[i+1])i++;
 return m[i]+(r[i]-raw)/(r[i]-r[i+1])*(m[i+1]-m[i]);
}
function rawInRange(code,raw){const r=CALIBRATION.raw[code];return raw<=r[0]&&raw>=r[r.length-1];}
root.CheetahAnalysis={parseCSV,parseTable,tableFromSheet,number,stats,thin,CALIBRATION,rawToMm,rawInRange};
if(typeof module!=='undefined')module.exports=root.CheetahAnalysis;
})(typeof window!=='undefined'?window:globalThis);
