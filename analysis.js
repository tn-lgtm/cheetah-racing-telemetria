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
 const rows=parseRows(text,delimiter);if(rows.length<2)throw Error('O CSV precisa de um cabeçalho e pelo menos uma linha de dados.');
 const headers=rows.shift();if(headers.length<minCols)throw Error(minCols>=4?'São necessárias pelo menos quatro colunas: uma para cada sensor.':'O CSV precisa ter pelo menos uma coluna de valores. Confira o separador.');
 if(headers.some(h=>!h)||new Set(headers).size!==headers.length)throw Error('Use um nome único e não vazio para cada coluna.');
 if(rows.some(r=>r.length!==headers.length))throw Error('Há linhas com quantidade de colunas diferente do cabeçalho. Verifique o separador e as vírgulas decimais.');
 return {headers,rows,delimiter};
}
function number(value){if(value==null||String(value).trim()==='')return null;const s=String(value).trim().replace(',','.');if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s))return null;const n=Number(s);return Number.isFinite(n)?n:null;}
function stats(values){
 if(!values.length)return null;let mean=0,min=Infinity,max=-Infinity;
 values.forEach((x,i)=>{mean+=(x-mean)/(i+1);min=Math.min(min,x);max=Math.max(max,x);});
 if(!Number.isFinite(mean))throw Error('Valores numéricos muito grandes para calcular com segurança. Verifique as unidades.');
 return {n:values.length,mean,min,max};
}
function thin(points,limit=700){if(points.length<=limit)return points;const out=[points[0]],size=Math.ceil((points.length-2)/Math.floor((limit-2)/2));for(let i=1;i<points.length-1;i+=size){let lo=i,hi=i;for(let j=i;j<Math.min(i+size,points.length-1);j++){if(points[j].y<points[lo].y)lo=j;if(points[j].y>points[hi].y)hi=j;}for(const k of [...new Set([lo,hi])].sort((a,b)=>a-b))out.push(points[k]);}out.push(points[points.length-1]);return out;}
root.CheetahAnalysis={parseCSV,number,stats,thin};
if(typeof module!=='undefined')module.exports=root.CheetahAnalysis;
})(typeof window!=='undefined'?window:globalThis);
