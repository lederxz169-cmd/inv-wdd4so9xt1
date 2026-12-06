(function(){
var $=function(i){return document.getElementById(i)};
var NOTAS={},alOpen=true,items={}, col=null, icol=null, ncol=null, ins={}, editId=null, mcol=null, mins={}, onlyLow=false, openG={}, current=null, mem=false;

function safeId(code){return code.replace(/[^A-Za-z0-9_.~:@+-]/g,function(c){return '_'+c.charCodeAt(0).toString(16)+'_'}).slice(0,180)}
function norm(c){return (c||'').trim().toUpperCase()}
function noteHtml(c){var n=NOTAS[safeId(c)];return n?'<div style="color:#ef4444;font-weight:700;font-size:13px;white-space:normal;margin-top:2px">⚠️ '+esc(n)+'</div>':''}
function minOf(id){return typeof mins[id]==='number'?mins[id]:5}
async function saveMin(id,v){if(mem){mins[id]=v;render();return}try{await mcol.doc(id).set({min:v})}catch(e){say('No se pudo guardar el mínimo',true);throw e}}
function esc(s){var d=document.createElement('div');d.textContent=s;return d.innerHTML}
function say(t,err){var dm=$('dMsg');if($('dlg').open){dm.textContent=t;dm.style.background=err?'#b91c1c':'#15803d';dm.style.display='block';clearTimeout(say.d);say.d=setTimeout(function(){dm.style.display='none'},3000)}var m=$('msg');m.textContent=t;m.className=err?'err':'';m.style.display='block';clearTimeout(say.t);say.t=setTimeout(function(){m.style.display='none'},3000)}

async function save(id,data){
  if(mem){items[id]=data;render();return}
  try{await col.doc(id).set(data)}catch(e){say('No se pudo guardar: '+(e&&e.message||e),true);throw e}
}
async function remove(id){
  if(mem){delete items[id];render();return}
  try{await col.doc(id).delete()}catch(e){say('No se pudo eliminar',true);throw e}
}

/* ---------- Inventario ---------- */
function groupsOf(arr){var g={},o=[];
  arr.forEach(function(m){var n=(m.name||'').trim(),k=n?'n:'+n.toLowerCase():'c:'+m.code;
    if(!g[k]){g[k]={key:k,name:n||m.code,named:!!n,total:0,codes:[],min:0};o.push(g[k])}
    var x=g[k];x.total+=m.qty;x.codes.push(m);x.min=Math.max(x.min,minOf(safeId(m.code)))});
  o.forEach(function(x){x.codes.sort(function(a,b){return a.code<b.code?-1:1})});return o}
function render(){
  var arr=Object.keys(items).map(function(k){return items[k]});
  var G=groupsOf(arr),tot=0,zero=0;
  arr.forEach(function(m){tot+=m.qty});G.forEach(function(x){if(x.total<=0)zero++});
  $('codes').innerHTML=arr.map(function(m){return '<option value="'+esc(m.code)+'" label="'+esc(m.name||'')+'">'}).join('');
  $('sTipos').textContent=G.length;$('sTotal').textContent=tot;$('sBajo').textContent=zero;
  $('grupos').style.display='none';
  var lowL=G.filter(function(x){return x.total<=x.min}).sort(function(a,b){return a.total-b.total});
  var A=$('alerta');
  if(!lowL.length){A.style.display='none';onlyLow=false}else{A.style.display='block';
    var agot=lowL.filter(function(x){return x.total<=0}),baj=lowL.filter(function(x){return x.total>0});
    var row=function(x){var p=x.min>0?Math.max(0,Math.min(100,Math.round(x.total/x.min*100))):0,cl=x.total<=0?'var(--bad)':'var(--warn)';return '<div class="alr"><div class="alr-t"><span class="alr-n">'+esc(x.name)+'</span><span class="alr-q" style="color:'+cl+'">'+x.total+'<small> / mín. '+x.min+'</small></span></div><div class="alr-b"><i style="width:'+p+'%;background:'+cl+'"></i></div></div>'};
    var sec=function(t,ic,l,cl){return l.length?'<div class="als"><div class="als-h" style="color:'+cl+'">'+ic+' '+t+' <span>('+l.length+')</span></div>'+l.map(row).join('')+'</div>':''};
    A.innerHTML='<div class="al-h"><b>⚠️ Stock bajo</b><span class="al-c">'+lowL.length+'</span><span class="al-tg">'+(alOpen?'▲':'▼')+'</span></div>'+(alOpen?sec('Agotados','⛔',agot,'var(--bad)')+sec('Por agotarse','🟡',baj,'var(--warn)'):'<div class="mut" style="margin-top:4px">'+agot.length+' agotados · '+baj.length+' por agotarse</div>')+'<button id="aLow" style="width:100%;margin-top:10px">'+(onlyLow?'Ver todos los materiales':'Ver solo estos en la lista')+'</button>';
    A.querySelector('.al-h').onclick=function(){alOpen=!alOpen;render()};
    $('aLow').onclick=function(){onlyLow=!onlyLow;render()}}
  var f=$('q').value.trim().toLowerCase();
  // Sin búsqueda: se ocultan los códigos en cero (así los equipos con serial ya usados no llenan la lista).
  var hz=!f&&!onlyLow,GV=hz?G.map(function(x){return Object.assign({},x,{codes:x.codes.filter(function(m){return m.qty>0})})}).filter(function(x){return x.codes.length}):G;
  var vis=GV.filter(function(x){if(onlyLow&&!(x.total<=x.min))return false;return !f||x.name.toLowerCase().indexOf(f)>-1||x.codes.some(function(m){return m.code.toLowerCase().indexOf(f)>-1})}).sort(function(a,b){return a.name.toLowerCase()<b.name.toLowerCase()?-1:1});
  var L=$('list');
  if(!vis.length){L.innerHTML='<div class="empty">'+(arr.length?'Sin resultados':'Aún no hay materiales. ¡Ingresa el primero!')+'</div>';return}
  L.innerHTML=vis.map(function(x,gi){
    var c=x.total<=0?'zero':x.total<=x.min?'low':'',multi=x.codes.length>1,lg=x.codes.length>5,auto=!!f&&x.codes.some(function(m){return m.code.toLowerCase().indexOf(f)>-1}),op=auto||!!openG[x.key];
    var head='<div class="item" style="align-items:flex-start"><div class="info"><div class="code">'+esc(x.name)+'</div><div class="nm" style="white-space:normal">'+(multi?x.codes.length+' códigos':(x.named?esc(x.codes[0].code):'Sin nombre'))+'</div>'+(multi?'':noteHtml(x.codes[0].code))+'</div><div class="qty '+c+'">'+x.total+'</div>'+(multi?(lg&&!auto?'<button data-k="'+gi+'">'+(op?'Ocultar ▲':'Desplegar ▼')+'</button>':''):'<button data-c="'+esc(safeId(x.codes[0].code))+'">Editar</button>')+'</div>';
    var subs=multi&&(!lg||op)?x.codes.map(function(m){return '<div class="item" style="padding:6px 0 6px 16px;border-top:0"><div class="info nm" style="white-space:normal">'+esc(m.code)+noteHtml(m.code)+'</div><div style="font-weight:600">'+m.qty+'</div><button data-c="'+esc(safeId(m.code))+'">Editar</button></div>'}).join(''):'';
    return head+subs}).join('');
  Array.prototype.forEach.call(L.querySelectorAll('button[data-c]'),function(b){b.onclick=function(){openDlg(b.getAttribute('data-c'))}});
  Array.prototype.forEach.call(L.querySelectorAll('button[data-k]'),function(b){b.onclick=function(){var k=vis[+b.getAttribute('data-k')].key;openG[k]=!openG[k];render()}});
}

$('aBtn').onclick=async function(){
  var code=norm($('aCode').value),qty=parseInt($('aQty').value,10),name=$('aName').value.trim();
  if(!code){say('Escribe un código',true);return}
  if(!(qty>0)){say('La cantidad debe ser mayor a 0',true);return}
  var id=safeId(code),ex=items[id];
  try{
    await save(id,{code:code,name:name||(ex&&ex.name)||'',qty:(ex?ex.qty:0)+qty,updated:Date.now()});
    say(ex?'Stock actualizado: '+code+' → '+(ex.qty+qty):'Material ingresado: '+code);
    $('aCode').value='';$('aQty').value='';$('aName').value='';chkCode();
  }catch(e){}
};
$('q').oninput=render;

function openDlg(id){
  current=id;var m=items[id];if(!m)return;
  $('dTitle').textContent=m.code;$('dCur').textContent='Cantidad actual: '+m.qty;
  $('dName').value=m.name||'';$('dMin').value=minOf(id);$('dQty').value='';$('dMsg').style.display='none';$('dlg').showModal();
}
function qtyVal(){var n=parseInt($('dQty').value,10);return isNaN(n)?null:n}
async function apply(newQty,msg){
  var m=items[current];
  try{await save(current,{code:m.code,name:m.name||'',qty:newQty,updated:Date.now()});say(msg);$('dQty').value='';$('dCur').textContent='Cantidad actual: '+newQty}catch(e){}
}
$('dAdd').onclick=function(){var n=qtyVal();if(!(n>0)){say('Escribe una cantidad válida',true);return}apply(items[current].qty+n,'Se sumaron '+n)};
$('dSub').onclick=function(){var n=qtyVal(),m=items[current];if(!(n>0)){say('Escribe una cantidad válida',true);return}
  if(n>m.qty){say('Solo hay '+m.qty+' disponibles',true);return}apply(m.qty-n,'Se quitaron '+n)};
$('dSet').onclick=function(){var n=qtyVal();if(n===null||n<0){say('Escribe una cantidad válida',true);return}apply(n,'Total fijado en '+n)};
$('dSave').onclick=async function(){var m=items[current];
  try{await save(current,{code:m.code,name:$('dName').value.trim(),qty:m.qty,updated:Date.now()});var mv=parseInt($('dMin').value,10);if(!isNaN(mv)&&mv>=0)await saveMin(current,mv);say('Cambios guardados')}catch(e){}};
$('dDel').onclick=async function(){
  if(!confirm('¿Eliminar '+items[current].code+' del inventario?'))return;
  try{await remove(current);$('dlg').close();say('Material eliminado')}catch(e){}};
$('dClose').onclick=function(){$('dlg').close()};

function today(){var d=new Date(),p=function(n){return ('0'+n).slice(-2)};return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())}
function fmt(f){var a=(f||'').split('-');return a.length===3?a[2]+'/'+a[1]+'/'+a[0]:f}
function tab(i){var vs=['vInv','vIns','vTr'],bs=['tInv','tIns','tTr'];vs.forEach(function(x,k){$(x).style.display=k===i?'block':'none'});bs.forEach(function(x,k){$(x).className=k===i?'on':''})}
$('tInv').onclick=function(){tab(0)};$('tIns').onclick=function(){tab(1)};$('tTr').onclick=function(){tab(2)};

/* ---------- Instalación (órdenes) ---------- */
var openO={},closedM={},OBODY={},oCur=null;
// Ítems opcionales de "Materiales utilizados".
var ITEMS=['DECO DIGITAL ADICIONAL NO CABLEADO VENTA UTP.','DECO DIGITAL ADICIONAL NO CABLEADO VENTA UTP','INSTALACION EMPAQUETADO NO CABLEADO FTTH','MO ARREGLO UNIDAD FTTH NR','INSTALACION INTERNET-TELEFONIA NO CABLEADO FTTH','TRASLADO INTERNET-TELEFONIA NO CABLEADO FTTH','INST EMPAQUETADO NO CABLEADO BROWNF FTTH','TRASLADO DECO DIGITAL ADICIONAL NO CABLEADO UTP','TRASLADO EMPAQUETADO NO CABLEADO FTTH','INSTALACION DECO DIGITAL WIFI','INSTALACION TOMA DE DATOS [TOMA UTP] VENTA FTTH'];
ITEMS.forEach(function(t){$('nItem').add(new Option(t,t))});
var MESES=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

function addLine(){var r=document.createElement('div');
  r.innerHTML='<div class="row"><input class="lc" list="codes" placeholder="Código" autocapitalize="characters"><input class="ln" readonly tabindex="-1" placeholder="Nombre del material" style="flex:1.6;color:var(--mut)"><input class="q lq" type="number" inputmode="numeric" min="1" placeholder="Unid."><button class="d" style="flex:0 0 44px">✕</button></div>';
  r.querySelector('button').onclick=function(){if($('nLines').children.length>1)r.remove();else{r.querySelector('.lc').value='';r.querySelector('.lq').value=''}};
  r.querySelector('.lc').oninput=function(){var v=norm(this.value),it=items[safeId(v)];r.querySelector('.ln').value=!v?'':it?(it.name||'Sin nombre'):'Código no encontrado';r.querySelector('.lq').placeholder=it?'máx '+it.qty:'Unid.'};
  var sel=document.createElement('select');sel.className='li';sel.style.cssText='width:100%;margin:-2px 0 8px;padding:8px;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--tx);font-size:14px';
  sel.innerHTML='<option value="">Item: mismo item</option>'+ITEMS.map(function(t){return '<option value="'+esc(t)+'">Item: '+esc(t)+'</option>'}).join('');
  r.appendChild(sel);
  $('nLines').appendChild(r)}
$('nAddLine').onclick=addLine;
async function saveIns(id,data){if(mem){ins[id]=data;renderIns();return}try{await icol.doc(id).set(data)}catch(e){say('No se pudo guardar la instalación',true);throw e}}
async function removeIns(id){if(mem){delete ins[id];renderIns();return}try{await icol.doc(id).delete()}catch(e){say('No se pudo eliminar',true);throw e}}

function chip(l,n){return '<span style="font-size:12px;padding:3px 8px;border-radius:99px;border:1px solid var(--bd);background:var(--card)">'+l+': <b>'+n+'</b></span>'}
function monthHead(mk,c){var p=mk.split('-'),nom=(p.length===2&&MESES[+p[1]-1])?MESES[+p[1]-1]+' '+p[0]:'Sin fecha';
  var tot=0;Object.keys(c).forEach(function(k){tot+=c[k]});
  var rows=[['Mantenimiento','Mantenimientos'],['Traslado Trío','Traslados Trío'],['Traslado Banda','Traslados Banda'],['Instalación Trío','Altas Trío'],['Instalación Banda','Altas Banda']];
  var known={},chips=rows.map(function(r){known[r[0]]=1;return chip(r[1],c[r[0]]||0)}).join('');
  var other=0;Object.keys(c).forEach(function(k){if(!known[k])other+=c[k]});
  if(other)chips+=chip('Sin clasificar',other);
  var sm=(c['Instalación Trío']||0)+(c['Instalación Banda']||0)+(c['Traslado Trío']||0)+(c['Traslado Banda']||0);
  chips+='<span style="font-size:12px;padding:3px 8px;border-radius:99px;background:var(--ac);color:var(--act)">Altas + traslados: <b>'+sm+'</b></span>';
  return '<div data-m="'+esc(mk)+'" style="margin-top:10px;padding:10px;border-radius:10px;background:var(--bg);border:1px solid var(--bd);cursor:pointer"><div style="display:flex;justify-content:space-between;font-weight:700"><span>📅 '+nom+' · '+tot+(tot===1?' orden':' órdenes')+'</span><span>'+(closedM[mk]?'▼':'▲')+'</span></div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">'+chips+'</div></div>'}

function renderIns(){
  var f=$('nq').value.trim().toLowerCase(),fe=$('nFiltro').value,ft=$('nFiltroT').value;
  var all=Object.keys(ins).map(function(k){return {id:k,v:ins[k]}});
  var arr=all.filter(function(o){var v=o.v;if(fe&&(v.estado||'Pendiente')!==fe)return false;if(ft&&(v.tipo||'Instalación')!==ft)return false;if(!f)return true;return (v.orden||'').toLowerCase().indexOf(f)>-1||(v.direccion||'').toLowerCase().indexOf(f)>-1||(v.materiales||[]).some(function(m){return m.code.toLowerCase().indexOf(f)>-1||(m.name||'').toLowerCase().indexOf(f)>-1})}).sort(function(a,b){return a.v.fecha<b.v.fecha?1:a.v.fecha>b.v.fecha?-1:(b.v.created||0)-(a.v.created||0)});
  var L=$('nList');
  if(!arr.length){L.innerHTML='<div class="empty">'+(all.length?'Sin resultados':'Aún no hay instalaciones registradas.')+'</div>';return}
  var dupO={};all.forEach(function(o){var k=o.v.orden;dupO[k]=(dupO[k]||0)+1});Object.keys(dupO).forEach(function(k){if(dupO[k]<2)delete dupO[k]});
  var cnt={};all.forEach(function(o){var m0=(o.v.fecha||'').slice(0,7),t0=o.v.tipo||'Instalación',c0=cnt[m0]=cnt[m0]||{};c0[t0]=(c0[t0]||0)+1});
  var html='<div class="mut" style="margin-bottom:6px">'+arr.length+(arr.length===1?' orden':' órdenes')+' · toca una para ver el detalle</div>';
  var lastM=null;
  html+=arr.map(function(o){
    var v=o.v,tp=v.tipo||'Instalación',dup=!!dupO[v.orden];
    var mk=(v.fecha||'').slice(0,7),mh='';if(mk!==lastM){lastM=mk;mh=monthHead(mk,cnt[mk])}
    if(closedM[mk])return mh;
    var col=tp.indexOf('Mantenimiento')===0?['#fbbf24','251,191,36','🛠️']:tp.indexOf('Traslado')===0?['#60a5fa','96,165,250','🚚']:['#4ade80','74,222,128','🔧'];
    var mats=v.materiales||[],units=0;mats.forEach(function(m){units+=m.qty});
    var head='<div data-ord="'+esc(o.id)+'" style="padding:12px;cursor:pointer;display:flex;gap:10px;align-items:flex-start"><div style="flex:1;min-width:0"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="font-size:17px;font-weight:700;color:'+(dup?'#ef4444':'var(--tx)')+'">'+(dup?'⚠️ ':'')+'Orden '+esc(v.orden)+'</span><span style="font-size:12px;padding:2px 8px;border-radius:99px;color:#fff;background:'+(v.estado==='Terminada'?'var(--ok)':'var(--warn)')+'">'+esc(v.estado||'Pendiente')+'</span></div><div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span style="font-size:12px;font-weight:600;padding:3px 10px;border-radius:99px;color:'+col[0]+';background:rgba('+col[1]+',.15)">'+col[2]+' '+esc(tp)+'</span><span class="mut">📅 '+esc(fmt(v.fecha))+'</span></div><div style="margin-top:8px;font-size:14px;white-space:normal;word-break:break-word">📍 '+esc(v.direccion||'Sin dirección')+'</div><div class="mut" style="margin-top:6px;font-size:12px">'+mats.length+(mats.length===1?' material':' materiales')+' · '+units+' unidades</div></div><div style="font-size:20px;color:var(--ac)">›</div></div>';
    var gk=[],g={};mats.forEach(function(m){var t=m.item||v.item||'Sin item';if(!g[t]){g[t]=[];gk.push(t)}g[t].push(m)});
    var mg=gk.map(function(t){return '<div style="margin-top:12px;font-size:12px;font-weight:700;letter-spacing:.04em;color:var(--ac)">'+esc(t)+'</div>'+g[t].map(function(m){var nm=m.name||(items[safeId(m.code)]||{}).name||'Sin nombre';return '<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px dashed var(--bd)"><div style="min-width:0"><div style="font-size:14px;font-weight:600">'+esc(nm)+'</div><div class="mut" style="font-size:12px">'+esc(m.code)+'</div></div><div style="font-weight:700;white-space:nowrap">× '+m.qty+'</div></div>'}).join('')}).join('');
    var body='<div style="padding:0 12px 12px;border-top:1px solid var(--bd)">'+(v.item?'<div class="mut" style="margin-top:10px;font-size:13px">Item de la orden: <b style="color:var(--tx)">'+esc(v.item)+'</b></div>':'')+mg+extraHtml(v)+'<div class="row" style="margin-top:12px"><button data-e="'+esc(o.id)+'">Editar</button><button data-t="'+esc(o.id)+'">'+(v.estado==='Terminada'?'Reabrir':'Terminar')+'</button><button class="d" data-i="'+esc(o.id)+'">Eliminar</button></div></div>';
    OBODY[o.id]=head.replace('data-ord="','data-x="').replace('<div style="font-size:20px;color:var(--ac)">›</div>','')+body;
    return mh+'<div style="margin:8px 0;border:1px solid '+(dup?'#ef4444':'var(--bd)')+';border-radius:14px;background:var(--card);overflow:hidden">'+head+'</div>'}).join('');
  L.innerHTML=html;
  Array.prototype.forEach.call(L.querySelectorAll('[data-m]'),function(b){b.onclick=function(){var k=b.getAttribute('data-m');closedM[k]=!closedM[k];renderIns()}});
}
function openOrd(id){var h=OBODY[id];if(!h)return;oCur=id;var B=$('oBody');B.innerHTML=h;
  Array.prototype.forEach.call(B.querySelectorAll('button[data-e]'),function(b){b.onclick=function(){$('oDlg').close();startEdit(b.getAttribute('data-e'))}});
  Array.prototype.forEach.call(B.querySelectorAll('button[data-t]'),function(b){b.onclick=function(){$('oDlg').close();toggleEstado(b.getAttribute('data-t'))}});
  Array.prototype.forEach.call(B.querySelectorAll('button[data-i]'),function(b){b.onclick=function(){$('oDlg').close();delIns(b.getAttribute('data-i'))}});
  $('oDlg').showModal()}
$('nList').addEventListener('click',function(e){var h=e.target.closest('[data-ord]');if(h)openOrd(h.getAttribute('data-ord'))});
$('oX').onclick=function(){$('oDlg').close()};

async function delIns(id){
  var v=ins[id];if(!v)return;
  if(!confirm('¿Eliminar la orden '+v.orden+'? Las unidades volverán al inventario.'))return;
  try{
    var agg={};(v.materiales||[]).concat(v.devoluciones||[]).forEach(function(x){agg[x.code]=(agg[x.code]||0)+x.qty});var ak=Object.keys(agg);
    for(var k=0;k<ak.length;k++){var m={code:ak[k],qty:agg[ak[k]]},sid=safeId(m.code),ex=items[sid];
      await save(sid,{code:m.code,name:(ex&&ex.name)||'',qty:(ex?ex.qty:0)+m.qty,updated:Date.now()})}
    await removeIns(id);if(editId===id)resetForm();say('Instalación eliminada y stock devuelto');
  }catch(e){}
}
$('nq').oninput=renderIns;$('nFiltro').onchange=renderIns;$('nFiltroT').onchange=renderIns;

function resetForm(){editId=null;$('nOrden').value='';$('nDir').value='';$('nEstado').value='Pendiente';$('nItem').value='';$('nTipo').value='Instalación Trío';$('nFecha').value=today();$('nLines').innerHTML='';addLine();$('nTitle').textContent='Registrar orden';$('nBtn').textContent='Guardar y descontar del stock';$('nCancel').style.display='none';$('retLines').innerHTML='';$('devLines').innerHTML='';$('secRet').style.display='none';$('secDev').style.display='none';$('tgRet').className='';$('tgDev').className='';chkOrden();markDups()}
$('nCancel').onclick=resetForm;
function startEdit(id){var v=ins[id];if(!v)return;editId=id;tab(1);
  $('nFecha').value=v.fecha;$('nOrden').value=v.orden;$('nDir').value=v.direccion;var tp=v.tipo||'Instalación';if(!Array.prototype.some.call($('nTipo').options,function(o){return o.value===tp}))$('nTipo').add(new Option(tp+' (anterior)',tp));$('nTipo').value=tp;$('nItem').value=v.item||'';$('nEstado').value=v.estado||'Pendiente';$('nLines').innerHTML='';
  (v.materiales||[]).forEach(function(m){addLine();var r=$('nLines').lastChild;r.querySelector('.lc').value=m.code;r.querySelector('.lc').oninput();r.querySelector('.lq').value=m.qty;if(m.item)r.querySelector('.li').value=m.item});
  if(!(v.materiales||[]).length)addLine();
  $('retLines').innerHTML='';$('devLines').innerHTML='';
  (v.retirados||[]).forEach(function(x){retLine(x.name,x.code)});(v.devoluciones||[]).forEach(function(x){devLine(x.code,x.qty)});
  var hr=(v.retirados||[]).length>0,hd=(v.devoluciones||[]).length>0;
  $('secRet').style.display=hr?'block':'none';$('tgRet').className=hr?'p':'';$('secDev').style.display=hd?'block':'none';$('tgDev').className=hd?'p':'';
  $('nTitle').textContent='Editando orden '+v.orden;chkOrden();markDups();$('nBtn').textContent='Guardar cambios';$('nCancel').style.display='block';window.scrollTo(0,0)}
async function toggleEstado(id){var v=ins[id];if(!v)return;var n=v.estado==='Terminada'?'Pendiente':'Terminada';
  try{await saveIns(id,Object.assign({},v,{estado:n}));say('Orden '+v.orden+': '+n)}catch(e){}}
function extraHtml(v){var h='';
  if((v.devoluciones||[]).length)h+='<div style="font-size:14px;margin-top:6px"><span class="mut">Devolución de equipo (descontado del stock):</span><br>'+v.devoluciones.map(function(m){var nm=m.name||(items[safeId(m.code)]||{}).name||'';return '• '+esc(nm||'Sin nombre')+' ('+esc(m.code)+') — '+m.qty+(m.qty===1?' unidad':' unidades')}).join('<br>')+'</div>';
  if((v.retirados||[]).length)h+='<div style="font-size:14px;margin-top:6px"><span class="mut">Equipo retirado del cliente:</span></div><div style="border:1px solid var(--bd);border-radius:10px;overflow:hidden;margin-top:4px">'+v.retirados.map(function(x){return '<div style="display:flex;justify-content:space-between;gap:8px;padding:7px 10px;border-top:1px solid var(--bd);font-size:13px"><b>'+esc(x.name)+'</b><span style="font-family:ui-monospace,Menlo,monospace" class="mut">'+esc(x.code)+'</span></div>'}).join('').replace('border-top:1px solid var(--bd);','')+'</div>';
  return h+(window.capHtml?window.capHtml(v):'')+(window.fotosHtml?window.fotosHtml(v,(v.materiales||[]).map(function(m){return {name:m.name||(items[safeId(m.code)]||{}).name||'',qty:m.qty}})):'')}
window.addEventListener('capturas',function(){try{renderIns()}catch(e){}});
function retLine(n,c){var r=document.createElement('div');r.className='row';
  r.innerHTML='<input class="rn" placeholder="Nombre del equipo"><input class="rc" placeholder="Código / serie"><button class="d" style="flex:0 0 44px">✕</button>';
  r.querySelector('button').onclick=function(){r.remove()};
  if(n)r.querySelector('.rn').value=n;if(c)r.querySelector('.rc').value=c;
  $('retLines').appendChild(r)}
function devLine(c,q){var r=document.createElement('div');
  r.innerHTML='<div class="row"><input class="lc" list="codes" placeholder="Código" autocapitalize="characters"><input class="ln" readonly tabindex="-1" placeholder="Nombre del material" style="flex:1.6;color:var(--mut)"><input class="q lq" type="number" inputmode="numeric" min="1" placeholder="Unid."><button class="d" style="flex:0 0 44px">✕</button></div>';
  r.querySelector('button').onclick=function(){r.remove()};
  r.querySelector('.lc').oninput=function(){var v=norm(this.value),it=items[safeId(v)];r.querySelector('.ln').value=!v?'':it?(it.name||'Sin nombre'):'Código no encontrado';r.querySelector('.lq').placeholder=it?'máx '+it.qty:'Unid.'};
  if(c){r.querySelector('.lc').value=c;r.querySelector('.lc').oninput()}if(q)r.querySelector('.lq').value=q;
  $('devLines').appendChild(r)}
function tgl(sec,btn,add,lines){var o=$(sec).style.display==='none';$(sec).style.display=o?'block':'none';$(btn).className=o?'p':'';if(o&&!$(lines).children.length)add()}
$('tgRet').onclick=function(){tgl('secRet','tgRet',function(){retLine()},'retLines')};
$('tgDev').onclick=function(){tgl('secDev','tgDev',function(){devLine()},'devLines')};
$('retAdd').onclick=function(){retLine()};$('devAdd').onclick=function(){devLine()};

$('nBtn').onclick=async function(){
  var fecha=$('nFecha').value,orden=$('nOrden').value.trim(),dir=$('nDir').value.trim(),estado=$('nEstado').value;
  if(!fecha||!orden||!dir){say('Completa fecha, número de orden y dirección',true);return}
  var needM={},needD={},rets=[],ml=[],i,c,q;
  var rows=$('nLines').children;
  for(i=0;i<rows.length;i++){c=norm(rows[i].querySelector('.lc').value);q=parseInt(rows[i].querySelector('.lq').value,10);
    if(!c&&isNaN(q))continue;
    if(!c||!(q>0)){say('Revisa código y unidades de cada material',true);return}
    if(!items[safeId(c)]){say('El código '+c+' no existe en el inventario',true);return}
    needM[c]=(needM[c]||0)+q;ml.push({code:c,item:rows[i].querySelector('.li')?rows[i].querySelector('.li').value:'',qty:q})}
  var drows=$('secDev').style.display==='none'?[]:$('devLines').children;
  for(i=0;i<drows.length;i++){c=norm(drows[i].querySelector('.lc').value);q=parseInt(drows[i].querySelector('.lq').value,10);
    if(!c&&isNaN(q))continue;
    if(!c||!(q>0)){say('Revisa código y unidades de cada devolución',true);return}
    if(!items[safeId(c)]){say('El código '+c+' (devolución) no existe en el inventario',true);return}
    needD[c]=(needD[c]||0)+q}
  var rr=$('secRet').style.display==='none'?[]:$('retLines').children;
  for(i=0;i<rr.length;i++){var rn=rr[i].querySelector('.rn').value.trim(),rc=rr[i].querySelector('.rc').value.trim();
    if(!rn&&!rc)continue;
    if(!rn||!rc){say('Completa nombre y código de cada equipo retirado',true);return}
    rets.push({name:rn,code:rc.toUpperCase()})}
  if(!Object.keys(needM).length&&!Object.keys(needD).length&&!rets.length){say('Agrega al menos un material, devolución o equipo retirado',true);return}
  var need={};[needM,needD].forEach(function(o){Object.keys(o).forEach(function(k){need[k]=(need[k]||0)+o[k]})});
  var prev=editId?ins[editId]:null,old={};
  if(prev)(prev.materiales||[]).concat(prev.devoluciones||[]).forEach(function(m){old[m.code]=(old[m.code]||0)+m.qty});
  var codes=Object.keys(need);Object.keys(old).forEach(function(k){if(codes.indexOf(k)<0)codes.push(k)});
  var deltas={};
  for(var j=0;j<codes.length;j++){var cd=codes[j],d=(need[cd]||0)-(old[cd]||0);deltas[cd]=d;
    if(d>0){var st=items[safeId(cd)].qty;if(d>st){say('Stock insuficiente de '+cd+' (hay '+st+')',true);return}}}
  var mk=function(o){return Object.keys(o).map(function(k){return {code:k,name:(items[safeId(k)]||{}).name||'',qty:o[k]}})};
  var mkm=function(a){var o={},r=[];a.forEach(function(l){var k=l.code+'||'+l.item;if(!o[k]){o[k]={code:l.code,name:(items[safeId(l.code)]||{}).name||'',item:l.item,qty:0};r.push(o[k])}o[k].qty+=l.qty});return r};
  try{
    await saveIns(editId||'i'+Date.now(),{fecha:fecha,orden:orden,direccion:dir,estado:estado,tipo:$('nTipo').value,item:$('nItem').value,materiales:mkm(ml),devoluciones:mk(needD),retirados:rets,created:(prev&&prev.created)||Date.now()});
    for(var k2=0;k2<codes.length;k2++){var cc=codes[k2];if(!deltas[cc])continue;var ex=items[safeId(cc)];
      await save(safeId(cc),{code:cc,name:(ex&&ex.name)||'',qty:(ex?ex.qty:0)-deltas[cc],updated:Date.now()})}
    say(prev?'Cambios guardados':'Orden guardada y stock descontado');
    resetForm();
  }catch(e){}
};
var RED='#ef4444',REDS='0 0 0 2px rgba(239,68,68,.35)';
function chkOrden(){var v=$('nOrden').value.trim(),dup=false;if(v)Object.keys(ins).forEach(function(k){if(k!==editId&&ins[k].orden===v)dup=true});
  $('hOrden').style.display=dup?'block':'none';$('nOrden').style.borderColor=dup?RED:'';$('nOrden').style.boxShadow=dup?REDS:''}
$('nOrden').addEventListener('input',chkOrden);
function markDups(){var anyD=false;
  ['nLines','devLines'].forEach(function(id){var rows=$(id).children,cnt={};
    Array.prototype.forEach.call(rows,function(r){var lc=r.querySelector('.lc');if(!lc)return;var c=norm(lc.value);if(!c)return;cnt[c]=(cnt[c]||0)+1});
    Array.prototype.forEach.call(rows,function(r){var lc=r.querySelector('.lc');if(!lc)return;var c=norm(lc.value),d=!!c&&cnt[c]>1;if(d)anyD=true;lc.style.borderColor=d?RED:'';lc.style.boxShadow=d?REDS:''})});
  $('hCod').style.display=anyD?'block':'none'}
/* Accesorios automáticos: por cada DECO, 1 HDMI + 1 PILA AA X2 + 1 CONTROL; por cada DONGLE, 1 PILA AAA X2. */
var ACC=[{k:'HDMI',code:'00008271',name:'HDMI',por:'deco'},{k:'PAA',code:'00009088',name:'PILA AA X2',por:'deco'},{k:'CTRL',code:'00008423',name:'CONTROL',por:'deco'},{k:'PAAA',code:'00009089',name:'PILA AAA X2',por:'dongle'}],accOff={};
function accCode(a){if(items[safeId(a.code)])return a.code;var best=null;Object.keys(items).forEach(function(k){var m=items[k];if((m.name||'').trim().toUpperCase()===a.name&&(!best||m.qty>best.qty))best=m});return best?best.code:a.code}
function syncAcc(){
  var rows=Array.prototype.slice.call($('nLines').children),n={deco:0,dongle:0},manual={};
  rows.forEach(function(r){var lc=r.querySelector('.lc');if(!lc)return;var c=norm(lc.value);if(!c)return;
    if(r.dataset.auto){return}
    manual[c]=1;var nm=((items[safeId(c)]||{}).name||'').toUpperCase(),q=parseInt(r.querySelector('.lq').value,10)||1;
    if(/DECO/.test(nm))n.deco+=q;else if(/DONGLE/.test(nm))n.dongle+=q});
  ACC.forEach(function(a){var code=accCode(a),row=rows.filter(function(r){return r.dataset.auto===a.k})[0],cant=n[a.por];
    if(!cant||accOff[a.k]||manual[code]){if(row&&!row.dataset.editado)row.remove();return}
    if(!row){addLine();row=$('nLines').lastChild;row.dataset.auto=a.k;row.querySelector('.lc').value=code;row.querySelector('.lc').oninput();
      var tag=document.createElement('div');tag.className='mut';tag.style.cssText='font-size:12px;margin:-4px 0 6px';tag.textContent='⚙️ Agregado automático por '+(a.por==='deco'?'deco':'dongle');row.insertBefore(tag,row.querySelector('.li'));
      row.querySelector('.lq').addEventListener('input',function(){row.dataset.editado='1'});
      row.querySelector('button').addEventListener('click',function(){accOff[a.k]=true},true)}
    if(!row.dataset.editado)row.querySelector('.lq').value=cant});
}
$('nLines').addEventListener('input',function(e){if(!(e.target.closest('[data-auto]')))setTimeout(syncAcc,0)});
$('nLines').addEventListener('change',function(e){if(!(e.target.closest('[data-auto]')))setTimeout(syncAcc,0)});
$('nLines').addEventListener('click',function(e){if(e.target.tagName==='BUTTON'&&!e.target.closest('[data-auto]'))setTimeout(syncAcc,0)});
var _resetForm=resetForm;resetForm=function(){accOff={};_resetForm()};$('nCancel').onclick=function(){resetForm()};
var _startEdit=startEdit;startEdit=function(id){accOff={HDMI:1,PAA:1,CTRL:1,PAAA:1};_startEdit(id)};
['nLines','devLines'].forEach(function(id){$(id).addEventListener('input',markDups);$(id).addEventListener('change',markDups);$(id).addEventListener('click',function(){setTimeout(markDups,0)})});
function chkCode(){var c=norm($('aCode').value),ex=c&&items[safeId(c)];
  $('hCode').style.display=ex?'block':'none';$('hCode').textContent=ex?'⚠️ Este código ya existe ('+(ex.name||'sin nombre')+', '+ex.qty+' en stock). Las unidades se sumarán.':'';
  $('aCode').style.borderColor=ex?RED:'';$('aCode').style.boxShadow=ex?REDS:''}
$('aCode').addEventListener('input',chkCode);

/* ---------- Transferencias ---------- */
var TR={},tcol=null;
function normN(s){return (s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim()}
// Si el nombre contiene "jhon" y "palacios", el técnico es el dueño del inventario.
function isMe(n){var s=normN(n);return s.indexOf('jhon')>-1&&s.indexOf('palacios')>-1}
function tEf(){var o=$('toN').value,d=$('tdN').value,el=$('tEf');el.style.color='';
  if(!o.trim()){el.textContent='';return}
  if(isMe(o)&&isMe(d)){el.textContent='⚠️ El origen y el destino son los dos tú';el.style.color='#ef4444';return}
  el.textContent=isMe(o)?'➖ El origen eres tú: las unidades se restarán de tu inventario.':'➕ El origen es otro técnico: las unidades se sumarán a tu inventario.'}
['toN','tdN'].forEach(function(id){$(id).addEventListener('input',tEf)});
function tLine(){var r=document.createElement('div');r.className='row';
  r.innerHTML='<input class="tc" list="codes" placeholder="Código" autocapitalize="characters"><input class="tn" placeholder="Nombre del equipo" style="flex:1.6"><input class="q tq" type="number" inputmode="numeric" min="1" placeholder="Cant."><button class="d" style="flex:0 0 44px">✕</button>';
  r.querySelector('button').onclick=function(){if($('tLines').children.length>1)r.remove();else{Array.prototype.forEach.call(r.querySelectorAll('input'),function(i){i.value=''})}};
  r.querySelector('.tc').oninput=function(){var it=items[safeId(norm(this.value))],n=r.querySelector('.tn');
    if(it){n.value=it.name||'';n.readOnly=true;r.querySelector('.tq').placeholder='máx '+it.qty}else{if(n.readOnly)n.value='';n.readOnly=false;r.querySelector('.tq').placeholder='Cant.'}};
  $('tLines').appendChild(r)}
$('tAdd').onclick=tLine;
async function saveTr(id,data){if(mem){TR[id]=data;renderTr();return}try{await tcol.doc(id).set(data)}catch(e){say('No se pudo guardar la transferencia',true);throw e}}
async function removeTr(id){if(mem){delete TR[id];renderTr();return}try{await tcol.doc(id).delete()}catch(e){say('No se pudo eliminar la transferencia',true);throw e}}
function tReset(){['toN','toC','tdN','tdC'].forEach(function(id){$(id).value=''});$('tDate').value=today();$('tLines').innerHTML='';tLine();tEf()}
async function tReg(){
  var fecha=$('tDate').value,on=$('toN').value.trim(),oc=$('toC').value.trim(),dn=$('tdN').value.trim(),dc=$('tdC').value.trim();
  if(!fecha||!on||!oc||!dn||!dc){say('Completa fecha, nombre y cédula de origen y destino',true);return}
  if(isMe(on)&&isMe(dn)){say('El origen y el destino no pueden ser los dos tú',true);return}
  var rows=$('tLines').children,need={},nm={},i;
  for(i=0;i<rows.length;i++){var c=norm(rows[i].querySelector('.tc').value),n=rows[i].querySelector('.tn').value.trim(),q=parseInt(rows[i].querySelector('.tq').value,10);
    if(!c&&!n&&isNaN(q))continue;
    if(!c||!(q>0)){say('Revisa código y cantidad de cada equipo',true);return}
    var ex0=items[safeId(c)];
    if(!ex0&&!n){say('El código '+c+' es nuevo: escribe el nombre del equipo',true);return}
    need[c]=(need[c]||0)+q;if(!nm[c])nm[c]=(ex0&&ex0.name)||n}
  var codes=Object.keys(need);
  if(!codes.length){say('Agrega al menos un equipo',true);return}
  var out=isMe(on);
  if(out){for(i=0;i<codes.length;i++){var e1=items[safeId(codes[i])];
    if(!e1){say('El código '+codes[i]+' no existe en tu inventario',true);return}
    if(need[codes[i]]>e1.qty){say('Stock insuficiente de '+codes[i]+' (hay '+e1.qty+')',true);return}}}
  var eq=codes.map(function(k){return {code:k,name:nm[k],qty:need[k]}});
  try{
    await saveTr('t'+Date.now(),{fecha:fecha,origen:{nombre:on,cedula:oc},destino:{nombre:dn,cedula:dc},equipos:eq,efecto:out?'resta':'suma',created:Date.now()});
    for(i=0;i<codes.length;i++){var cd=codes[i],sid=safeId(cd),ex=items[sid];
      await save(sid,{code:cd,name:(ex&&ex.name)||nm[cd],qty:out?ex.qty-need[cd]:(ex?ex.qty:0)+need[cd],updated:Date.now()})}
    say(out?'Transferencia registrada: se restaron del inventario':'Transferencia registrada: se sumaron al inventario');
    tReset();
  }catch(e){}
}
$('tBtn').onclick=tReg;
function renderTr(){
  var f=$('tq').value.trim().toLowerCase();
  var all=Object.keys(TR).map(function(k){return {id:k,v:TR[k]}});
  var arr=all.filter(function(o){var v=o.v;if(!f)return true;var s=[v.origen.nombre,v.origen.cedula,v.destino.nombre,v.destino.cedula].join(' ').toLowerCase();return s.indexOf(f)>-1||v.equipos.some(function(m){return m.code.toLowerCase().indexOf(f)>-1||(m.name||'').toLowerCase().indexOf(f)>-1})}).sort(function(a,b){return a.v.fecha<b.v.fecha?1:a.v.fecha>b.v.fecha?-1:(b.v.created||0)-(a.v.created||0)});
  var L=$('tList');
  if(!arr.length){L.innerHTML='<div class="empty">'+(all.length?'Sin resultados':'Aún no hay transferencias registradas.')+'</div>';return}
  L.innerHTML=arr.map(function(o){var v=o.v,out=v.efecto==='resta';
    return '<div style="margin:8px 0;border:1px solid var(--bd);border-radius:14px;background:var(--card);padding:12px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><b>📅 '+esc(fmt(v.fecha))+'</b><span style="font-size:12px;font-weight:600;padding:3px 10px;border-radius:99px;color:'+(out?'#f87171':'#4ade80')+';background:'+(out?'rgba(248,113,113,.15)':'rgba(74,222,128,.15)')+'">'+(out?'⬆️ Salida: resta de tu inventario':'⬇️ Entrada: suma a tu inventario')+'</span></div>'
    +'<div class="mut" style="margin-top:10px;font-size:12px;font-weight:700;letter-spacing:.04em">ORIGEN</div><div><b>'+esc(v.origen.nombre)+'</b> · C.C. '+esc(v.origen.cedula)+'</div>'
    +'<div class="mut" style="margin-top:8px;font-size:12px;font-weight:700;letter-spacing:.04em">DESTINO</div><div><b>'+esc(v.destino.nombre)+'</b> · C.C. '+esc(v.destino.cedula)+'</div>'
    +'<div style="margin-top:10px;font-size:12px;font-weight:700;letter-spacing:.04em;color:var(--ac)">EQUIPOS</div>'+v.equipos.map(function(m){return '<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px dashed var(--bd)"><div style="min-width:0"><div style="font-size:14px;font-weight:600">'+esc(m.name||'Sin nombre')+'</div><div class="mut" style="font-size:12px">'+esc(m.code)+'</div></div><div style="font-weight:700;white-space:nowrap">× '+m.qty+'</div></div>'}).join('')
    +'<button class="d" data-td="'+esc(o.id)+'" style="margin-top:10px;width:100%">Eliminar</button></div>'}).join('');
  Array.prototype.forEach.call(L.querySelectorAll('button[data-td]'),function(b){b.onclick=function(){delTr(b.getAttribute('data-td'))}});
}
async function delTr(id){var v=TR[id];if(!v)return;
  if(!confirm('¿Eliminar esta transferencia? El stock se revertirá.'))return;
  var back=v.efecto==='resta',i,m,ex;
  if(!back){for(i=0;i<v.equipos.length;i++){m=v.equipos[i];ex=items[safeId(m.code)];if(!ex||ex.qty<m.qty){say('No se puede revertir: ya no hay stock suficiente de '+m.code,true);return}}}
  try{
    for(i=0;i<v.equipos.length;i++){m=v.equipos[i];ex=items[safeId(m.code)];
      await save(safeId(m.code),{code:m.code,name:(ex&&ex.name)||m.name||'',qty:back?(ex?ex.qty:0)+m.qty:ex.qty-m.qty,updated:Date.now()})}
    await removeTr(id);say('Transferencia eliminada y stock revertido');
  }catch(e){}
}
$('tq').oninput=renderTr;

/* ---------- Equipos retirados y entrega con huella ---------- */
var ENT={},REC={},ecol=null,rcol=null,huellaOk=null,rPend=[];
function retItems(){var a=[];Object.keys(ins).forEach(function(k){(ins[k].retirados||[]).forEach(function(x){a.push({key:k+'|'+x.code,id:k,orden:ins[k].orden,name:x.name,code:x.code})})});return a}
function deliveredSet(){var s={};Object.keys(ENT).forEach(function(k){(ENT[k].equipos||[]).forEach(function(e){s[e.key]=1})});return s}
function renderRet(){var all=retItems(),d=deliveredSet(),pend=all.filter(function(i){return !d[i.key]});
  $('rPend').textContent=pend.length;$('rEnt').textContent=all.length-pend.length;$('rSum').textContent=pend.length+' por entregar';
  var rf=($('rq').value||'').trim().toLowerCase(),pendF=rf?pend.filter(function(i){return ((i.name||'')+' '+i.code+' '+i.orden).toLowerCase().indexOf(rf)>-1}):pend;var g={};pendF.forEach(function(i){var n=(i.name||'').trim()||'Sin nombre',k=n.toLowerCase();if(!g[k])g[k]={n:n,c:0,its:[]};g[k].c++;g[k].its.push(i)});
  var gl=Object.keys(g).map(function(k){return g[k]}).sort(function(a,b){return b.c-a.c});
  $('rGroups').innerHTML=gl.length?gl.map(function(x){return '<div style="margin:8px 0;border:1px solid var(--bd);border-radius:12px;overflow:hidden"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;background:rgba(239,68,68,.12)"><b style="font-size:15px">'+esc(x.n)+'</b><span style="font-weight:700;padding:2px 10px;border-radius:99px;background:var(--ac);color:#fff">'+x.c+'</span></div>'+x.its.map(function(i){return '<div style="display:flex;justify-content:space-between;gap:8px;padding:7px 12px;border-top:1px solid var(--bd);font-size:13px"><span style="font-family:ui-monospace,Menlo,monospace">'+esc(i.code)+'</span><span class="mut">Orden '+esc(i.orden)+'</span></div>'}).join('')+'</div>'}).join(''):'<div class="empty">No hay equipos retirados por entregar</div>';
  $('rBtn').style.display=pend.length?'block':'none';
  var hl=Object.keys(ENT).map(function(k){return ENT[k]}).filter(function(v){return !rf||(v.recibio.nombre+' '+v.recibio.cedula+' '+v.equipos.map(function(e){return (e.name||'')+' '+e.code+' '+e.orden}).join(' ')).toLowerCase().indexOf(rf)>-1}).sort(function(a,b){return (b.hora||0)-(a.hora||0)});
  $('rHist').innerHTML=hl.length?hl.map(function(v){return '<div style="margin:8px 0;border:1px solid var(--bd);border-radius:12px;overflow:hidden"><div style="padding:10px 12px;background:rgba(239,68,68,.12)"><b>📅 '+esc(fmt(v.fecha))+(v.hora?' · 🕐 '+esc(new Date(v.hora).toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'})):'')+'</b> · '+(v.metodo==='huella'?'👆 Con huella':'✍️ Sin huella')+'<div style="font-size:13px;margin-top:2px">Recibió: <b>'+esc(v.recibio.nombre)+'</b> · C.C. '+esc(v.recibio.cedula)+'</div></div>'+v.equipos.map(function(e){return '<div style="display:flex;justify-content:space-between;gap:8px;padding:7px 12px;border-top:1px solid var(--bd);font-size:13px"><span><b>'+esc(e.name||'Sin nombre')+'</b><br><span style="font-family:ui-monospace,Menlo,monospace" class="mut">'+esc(e.code)+'</span></span><span class="mut" style="white-space:nowrap">Orden '+esc(e.orden)+'</span></div>'}).join('')+'</div>'}).join(''):'<div class="empty">Aún no hay entregas</div>'}
function rSay(t,err){var m=$('rMsg');m.textContent=t;m.style.background=err?'#b91c1c':'#15803d';m.style.display='block'}
function setHuellaUI(){$('rHuella').style.display=huellaOk?'block':'none';$('rManual').style.display=huellaOk?'none':'block';if(!huellaOk)rSay('Este dispositivo o esta pantalla no permite confirmar con huella desde la página.',true)}
async function chkHuella(){if(huellaOk===null){try{huellaOk=!!(window.PublicKeyCredential&&await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())}catch(e){huellaOk=false}}setHuellaUI()}
$('rBtn').onclick=function(){var d=deliveredSet();rPend=retItems().filter(function(i){return !d[i.key]});
  $('rPick').innerHTML=rPend.map(function(i,n){return '<label style="display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px dashed var(--bd)"><input type="checkbox" data-r="'+n+'" checked style="width:auto;padding:0"><span style="font-size:14px"><b>'+esc(i.name||'Sin nombre')+'</b><br><span class="mut">'+esc(i.code)+' · orden '+esc(i.orden)+'</span></span></label>'}).join('');
  $('rName').value='';$('rCed').value='';$('rMsg').style.display='none';var nw=new Date();$('rFecha').textContent='📅 '+fmt(today())+' · 🕐 '+nw.toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'});$('rDlg').showModal();chkHuella()};
$('rClose').onclick=function(){$('rDlg').close()};
$('rq').oninput=renderRet;
function pickSel(){var sel=[];Array.prototype.forEach.call($('rPick').querySelectorAll('input[data-r]'),function(c){if(c.checked)sel.push(rPend[+c.getAttribute('data-r')])});
  var nom=$('rName').value.trim(),ced=$('rCed').value.trim();
  if(!sel.length){rSay('Marca al menos un equipo',true);return null}
  if(!nom||!ced){rSay('Escribe nombre y cédula de quien recibe',true);return null}
  return {sel:sel,nom:nom,ced:ced}}
function b64(buf){return btoa(String.fromCharCode.apply(null,new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function unb64(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
// Huella con WebAuthn: solo funciona en https o en http://localhost.
async function webauthn(ced,nom){var ch=crypto.getRandomValues(new Uint8Array(32)),rec=REC[ced];
  if(rec&&rec.credId){await navigator.credentials.get({publicKey:{challenge:ch,timeout:60000,userVerification:'required',allowCredentials:[{type:'public-key',id:unb64(rec.credId),transports:['internal']}]}});return {id:rec.credId,nuevo:false}}
  var c=await navigator.credentials.create({publicKey:{challenge:ch,rp:{name:'Inventario'},user:{id:new TextEncoder().encode('rec-'+ced),name:nom,displayName:nom},pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required',residentKey:'discouraged'},timeout:60000}});
  return {id:b64(c.rawId),nuevo:true}}
async function finishEnt(p,metodo,w){
  var eq=p.sel.map(function(i){return {key:i.key,orden:i.orden,name:i.name||'',code:i.code}});
  var doc={fecha:today(),hora:Date.now(),recibio:{nombre:p.nom,cedula:p.ced},metodo:metodo,equipos:eq};
  try{
    if(w&&w.nuevo){var rr={nombre:p.nom,cedula:p.ced,credId:w.id};if(mem){REC[p.ced]=rr}else{await rcol.doc(p.ced).set(rr)}}
    var id='e'+Date.now();
    if(mem){ENT[id]=doc;renderRet()}else{await ecol.doc(id).set(doc)}
    $('rDlg').close();say('Entrega registrada: '+eq.length+(eq.length===1?' equipo':' equipos')+' a '+p.nom);
  }catch(e){rSay('No se pudo guardar la entrega',true)}}
$('rHuella').onclick=async function(){var p=pickSel();if(!p)return;
  var w;try{w=await webauthn(p.ced,p.nom)}catch(e){
    if(e&&(e.name==='SecurityError'||e.name==='NotSupportedError')){huellaOk=false;setHuellaUI()}else rSay('No se confirmó la huella. Intenta de nuevo.',true);return}
  await finishEnt(p,'huella',w)};
$('rManual').onclick=async function(){var p=pickSel();if(!p)return;await finishEnt(p,'manual',null)};
$('retBox').onclick=function(){var w=$('rPanel');w.style.display=w.style.display==='block'?'none':'block'};

/* ---------- Excel ---------- */
var dl=null;
$('xBtn').onclick=async function(){
  var arr=Object.keys(items).map(function(k){return items[k]}).sort(function(a,b){return a.code<b.code?-1:1});
  if(!arr.length){say('No hay materiales para exportar',true);return}
  if(typeof XLSX==='undefined'){say('No se pudo cargar el generador de Excel',true);return}
  try{
    var rows=[['Código','Nombre / descripción','Cantidad']].concat(arr.map(function(m){return [m.code,m.name||'',m.qty]}));
    rows.push([],['TOTAL',arr.length+' materiales',arr.reduce(function(s,m){return s+m.qty},0)]);
    var ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=[{wch:16},{wch:34},{wch:12}];
    var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Inventario');
    var il=Object.keys(ins).map(function(k){return ins[k]}).sort(function(a,b){return a.fecha<b.fecha?-1:1});
    if(il.length){var ir=[['Fecha','N.º de orden','Tipo','Dirección','Estado','Código','Material','Unidades','Concepto','Item']];
      il.forEach(function(v){(v.materiales||[]).forEach(function(m){ir.push([fmt(v.fecha),v.orden,v.tipo||'Instalación',v.direccion,v.estado||'Pendiente',m.code,m.name||(items[safeId(m.code)]||{}).name||'',m.qty,'Material utilizado',m.item||v.item||''])});var bs=[fmt(v.fecha),v.orden,v.tipo||'Instalación',v.direccion,v.estado||'Pendiente'];(v.devoluciones||[]).forEach(function(m){ir.push(bs.concat([m.code,m.name||(items[safeId(m.code)]||{}).name||'',m.qty,'Devolución',v.item||'']))});(v.retirados||[]).forEach(function(x){ir.push(bs.concat([x.code,x.name,'','Equipo retirado',v.item||'']))})});
      var ws2=XLSX.utils.aoa_to_sheet(ir);ws2['!cols']=[{wch:12},{wch:14},{wch:16},{wch:36},{wch:12},{wch:16},{wch:28},{wch:10}];
      XLSX.utils.book_append_sheet(wb,ws2,'Instalaciones')}
    var tl=Object.keys(TR).map(function(k){return TR[k]}).sort(function(a,b){return a.fecha<b.fecha?-1:1});
    if(tl.length){var tr=[['Fecha','Origen','Cédula origen','Destino','Cédula destino','Efecto','Código','Equipo','Cantidad']];
      tl.forEach(function(v){v.equipos.forEach(function(m){tr.push([fmt(v.fecha),v.origen.nombre,v.origen.cedula,v.destino.nombre,v.destino.cedula,v.efecto==='resta'?'Salida (resta)':'Entrada (suma)',m.code,m.name||'',m.qty])})});
      var ws3=XLSX.utils.aoa_to_sheet(tr);ws3['!cols']=[{wch:12},{wch:26},{wch:14},{wch:26},{wch:14},{wch:16},{wch:16},{wch:30},{wch:10}];
      XLSX.utils.book_append_sheet(wb,ws3,'Transferencias')}
    var buf=XLSX.write(wb,{bookType:'xlsx',type:'array'});
    var d=new Date(),p=function(n){return ('0'+n).slice(-2)};
    await dl.save({filename:'inventario-'+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'.xlsx',data:buf});
    say('Archivo listo');
  }catch(e){if(!e||e.code!=='declined')say('No se pudo descargar',true)}
};
try{claude.use('downloads').then(function(x){if(x){dl=x;$('xBtn').style.display='block'}})}catch(e){}

$('iBtn').onclick=function(){if(typeof XLSX==='undefined'){say('No se pudo cargar el lector de Excel',true);return}$('iFile').click()};
$('iFile').onchange=function(){
  var f=this.files[0],inp=this;if(!f)return;
  var r=new FileReader();
  r.onload=async function(){
    try{
      var wb=XLSX.read(new Uint8Array(r.result),{type:'array'});
      var rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''});
      var rep=$('iMode').value==='rep';
      if(rep&&!confirm('Se reemplazarán las cantidades de los códigos del archivo. ¿Continuar?')){inp.value='';return}
      var agg={},bad=0;
      rows.forEach(function(row,i){
        var code=norm(String(row[0]||'')),name=String(row[1]||'').trim(),qty=parseInt(row[2],10);
        if(!code)return;
        if(isNaN(qty)){if(i>0)bad++;return}
        if(qty<0||(qty===0&&!rep)){bad++;return}
        var id=safeId(code);
        if(!agg[id])agg[id]={code:code,name:name,qty:0};
        agg[id].qty+=qty;if(name)agg[id].name=name;
      });
      var ids=Object.keys(agg);
      if(!ids.length){say('No se encontraron filas válidas',true);return}
      for(var k=0;k<ids.length;k++){
        var a=agg[ids[k]],ex=items[ids[k]];
        await save(ids[k],{code:a.code,name:a.name||(ex&&ex.name)||'',qty:rep?a.qty:(ex?ex.qty:0)+a.qty,updated:Date.now()});
      }
      say((rep?'Actualizados ':'Importados ')+ids.length+' materiales'+(bad?' ('+bad+' filas omitidas)':''));
    }catch(e){say('No se pudo leer el archivo',true)}
    inp.value='';
  };
  r.readAsArrayBuffer(f);
};

/* ---------- Respaldo JSON ---------- */
$('bkExp').onclick=function(){if(window.respaldo){window.respaldo.exportar();say('Respaldo descargado')}};
$('bkImp').onclick=function(){$('bkFile').click()};
$('bkFile').onchange=function(){var f=this.files[0],inp=this;if(!f)return;
  if(!confirm('Esto reemplaza todos los datos actuales por los del respaldo. ¿Continuar?')){inp.value='';return}
  var r=new FileReader();
  r.onload=function(){try{
      var txt;
      if(/\.zip$/i.test(f.name)){ // respaldo comprimido: se busca el .json adentro
        if(typeof XLSX==='undefined'||!XLSX.CFB)throw new Error('sin lector zip');
        var z=XLSX.CFB.read(new Uint8Array(r.result),{type:'array'}),ent=null;
        z.FileIndex.forEach(function(e,i){if(!ent&&/\.json$/i.test(z.FullPaths[i]||e.name)&&e.content&&e.content.length)ent=e});
        if(!ent)throw new Error('el zip no tiene .json');
        txt=new TextDecoder('utf-8').decode(ent.content instanceof Uint8Array?ent.content:new Uint8Array(ent.content));
      }else{txt=new TextDecoder('utf-8').decode(new Uint8Array(r.result))}
      window.respaldo.restaurar(txt);say('Respaldo restaurado')
    }catch(e){say('El archivo de respaldo no es válido',true)}inp.value=''};
  r.readAsArrayBuffer(f)};

/* ---------- Arranque ---------- */
$('tDate').value=today();tLine();renderTr();renderRet();
$('nFecha').value=today();addLine();renderIns();
function startMem(){mem=true;render();say('Modo sin conexión: los datos no se guardarán',true)}
render();
var timer=setTimeout(function(){if(!col)startMem()},10000);
try{
  claude.use('db').then(function(db){
    if(!db){clearTimeout(timer);startMem();return}
    clearTimeout(timer);
    col=db.collection('materiales');
    icol=db.collection('instalaciones');
    tcol=db.collection('transferencias');
    tcol.onSnapshot(function(s){var o={};s.docs.forEach(function(d){var v=d.data();if(v&&v.equipos&&v.origen&&v.destino)o[d.id]=v});TR=o;renderTr()},function(){say('Error al leer las transferencias',true)});
    ecol=db.collection('entregas');
    ecol.onSnapshot(function(s){var o={};s.docs.forEach(function(d){var v=d.data();if(v&&v.equipos&&v.recibio)o[d.id]=v});ENT=o;renderRet()},function(){say('Error al leer las entregas',true)});
    rcol=db.collection('receptores');
    rcol.onSnapshot(function(s){var o={};s.docs.forEach(function(d){var v=d.data();if(v&&v.cedula)o[d.id]=v});REC=o},function(){});
    ncol=db.collection('notas');
    ncol.onSnapshot(function(s){var o={};s.docs.forEach(function(d){var v=d.data();if(v&&v.nota)o[d.id]=v.nota});NOTAS=o;render()},function(){});
    mcol=db.collection('minimos');
    mcol.onSnapshot(function(s){var o={};s.docs.forEach(function(d){var v=d.data();if(v&&typeof v.min==='number')o[d.id]=v.min});mins=o;render()},function(){});
    icol.onSnapshot(function(s){var o={};s.docs.forEach(function(d){var v=d.data();if(v&&v.materiales)o[d.id]=v});ins=o;renderIns();renderRet()},function(){say('Error al leer las instalaciones',true)});
    col.onSnapshot(function(s){
      var o={};s.docs.forEach(function(d){var v=d.data();if(v&&typeof v.qty==='number')o[d.id]=v});
      items=o;render();
    },function(){say('Error al leer el inventario',true)});
  });
}catch(e){startMem()}
})();
