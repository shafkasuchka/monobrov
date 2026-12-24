const SK='iskra:session', DK='iskra:main', TL='iskra:testlog';
const ST={new:'Новый',confirmed:'Подтверждён',in_production:'В производстве',ready:'Готов к отгрузке',shipped:'Отгружен',cancelled:'Отменён'};
const TR={
  new:[['confirmed','Подтвердить',['sales','director']],['cancelled','Отменить',['sales','director']]],
  confirmed:[['in_production','Передать в производство',['production','director']],['cancelled','Отменить',['sales','director']]],
  in_production:[['ready','Производство завершено',['production','director']]],
  ready:[['shipped','Отгрузить со склада',['warehouse','director']]],
  shipped:[],cancelled:[]
};
const ROLE={director:'Директор',sales:'Менеджер по продажам',production:'Начальник производства',warehouse:'Кладовщик'};
const ACCESS={customers:['sales','director'],products:['warehouse','director'],orders:['sales','director'],reset:['director']};
const NAV=[{id:'dash',t:'Сводка'},{id:'orders',t:'Заказы'},{id:'customers',t:'Клиенты'},{id:'products',t:'Номенклатура'},{id:'rep',t:'Отчёты'},{id:'tests',t:'Проверка'},{id:'reset',t:'Сброс',only:['director']}];
const REFS={orders:{customer_id:'customers'},order_items:{order_id:'orders',product_id:'products'},order_log:{order_id:'orders'}};
const CHILDREN={customers:[['orders','customer_id']],products:[['order_items','product_id']],orders:[['order_items','order_id'],['order_log','order_id']]};
const CASCADE={orders:1};
const LABEL={orders:'заказы',order_items:'позиции',order_log:'журнал'};

const hist=(id,path)=>path.map((to,i)=>({order_id:id,from:i?path[i-1]:null,to,user:'Иванова О.П.',at:'2026-12-01T09:00:00.000Z'}));
const SEED={
  users:[{name:'Андреева С.А.',role:'director'},{name:'Иванова О.П.',role:'sales'},{name:'Сидорова А.Н.',role:'warehouse'}],
  customers:[
    {name:'ООО «СтройМонтаж»',inn:'3325000001',phone:'+7 49245 00001',email:'zakaz@stroymontazh.example'},
    {name:'АО «Торговый дом Волга»',inn:'3327000002',phone:'+7 49231 00002',email:'info@volga-td.example'},
    {name:'ИП Кузнецов Р.А.',inn:'332700000003',phone:'',email:''}],
  products:[
    {name:'Фланец стальной Ø100',sku:'FL-100',unit:'шт',price:850,stock:120},
    {name:'Втулка бронзовая 25×30',sku:'VT-2530',unit:'шт',price:215.5,stock:4},
    {name:'Шестерня косозубая m2',sku:'SH-M2',unit:'шт',price:1340,stock:35},
    {name:'Кронштейн К-12',sku:'KR-12',unit:'шт',price:460,stock:60}],
  orders:[
    {customer_id:1,date:'2026-11-20',status:'shipped',comment:'Партия на декабрь'},
    {customer_id:2,date:'2026-12-05',status:'in_production',comment:'Срочно'},
    {customer_id:3,date:'2026-12-18',status:'new',comment:''}],
  order_items:[
    {order_id:1,product_id:1,qty:20,price:850},{order_id:1,product_id:4,qty:10,price:460},
    {order_id:2,product_id:3,qty:15,price:1340},{order_id:3,product_id:2,qty:10,price:215.5}],
  order_log:[...hist(1,['new','confirmed','in_production','ready','shipped']),...hist(2,['new','confirmed','in_production']),...hist(3,['new'])]
};


const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n||0).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
const fdate=d=>!d?'—':(d.length>10?new Date(d).toLocaleString('ru-RU'):d.split('-').reverse().join('.'));
const today=()=>new Date().toISOString().slice(0,10);
const ordNum=id=>'З-'+String(id).padStart(4,'0');
const badge=s=>`<span class="badge s-${s}">${ST[s]}</span>`;
const readJSON=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
const num=s=>s===''?NaN:Number(s);
class AppError extends Error{}

class DB{
  constructor(ns,seed){
    this.key='iskra:'+ns; this.tables={}; this.persist=true;
    const saved=readJSON(this.key);
    if(saved&&saved.tables&&Object.keys(saved.tables).length) this.tables=saved.tables;
    else{
      for(const k in seed) this.tables[k]={seq:0,rows:{}};
      for(const k in seed) for(const r of seed[k]) this.insert(k,{...r},true);
      this.save();
    }
  }
  save(){ try{ localStorage.setItem(this.key,JSON.stringify({v:1,savedAt:new Date().toISOString(),tables:this.tables})) }catch(e){ this.persist=false } }
  T(t){ if(!this.tables[t]) throw new AppError('Нет таблицы '+t); return this.tables[t]; }
  all(t){ return Object.values(this.T(t).rows).sort((a,b)=>a.id-b.id) }
  find(t,id){ const r=this.T(t).rows[id]; return r?{...r}:null }
  get(t,id){ const r=this.find(t,id); if(!r) throw new AppError(`Запись не найдена (${t} #${id})`); return r }
  checkRefs(t,d){
    for(const [fk,ref] of Object.entries(REFS[t]||{})){
      if(d[fk]!=null && !this.find(ref,d[fk])) throw new AppError(`Связанная запись не найдена: ${LABEL[ref]||ref} #${d[fk]}`);
    }
  }
  insert(t,data,silent){
    const tb=this.T(t); this.checkRefs(t,data);
    const id=++tb.seq; tb.rows[id]={...data,id,createdAt:new Date().toISOString()};
    if(!silent) this.save(); return id;
  }
  update(t,id,patch){
    const tb=this.T(t); if(!tb.rows[id]) throw new AppError('Запись не найдена');
    const next={...tb.rows[id],...patch,id}; this.checkRefs(t,next);
    tb.rows[id]=next; this.save();
  }
  remove(t,id){
    const tb=this.T(t); if(!tb.rows[id]) throw new AppError('Запись не найдена');
    for(const [ct,fk] of CHILDREN[t]||[]){
      const kids=this.all(ct).filter(r=>r[fk]===id);
      if(!kids.length) continue;
      if(CASCADE[t]) kids.forEach(k=>delete this.T(ct).rows[k.id]);
      else throw new AppError(`Нельзя удалить: есть связанные записи (${LABEL[ct]}: ${kids.length})`);
    }
    delete tb.rows[id]; this.save();
  }
}


function validateCustomer(d,db,self){
  const e={};
  if(!d.name||d.name.length<3) e.name='Не короче 3 символов';
  if(!/^(\d{10}|\d{12})$/.test(d.inn)) e.inn='ИНН: 10 или 12 цифр';
  else if(db.all('customers').some(c=>c.inn===d.inn&&c.id!==self)) e.inn='Клиент с таким ИНН уже есть';
  if(d.phone&&!/^[+\d\s()-]{6,20}$/.test(d.phone)) e.phone='Некорректный телефон';
  if(d.email&&!/^\S+@\S+\.\S+$/.test(d.email)) e.email='Некорректный e-mail';
  return e;
}
function validateProduct(d,db,self){
  const e={};
  if(!d.name||d.name.length<2) e.name='Не короче 2 символов';
  if(!d.sku) e.sku='Укажите артикул';
  else if(db.all('products').some(p=>p.sku===d.sku&&p.id!==self)) e.sku='Артикул уже используется';
  if(!d.unit) e.unit='Укажите единицу измерения';
  if(d.price===''||!(Number(d.price)>=0)) e.price='Цена не может быть отрицательной';
  if(!/^\d+$/.test(d.stock)) e.stock='Остаток — целое число не меньше 0';
  return e;
}
function validateOrder(d,db){
  const e={};
  if(!d.customer_id||!db.find('customers',d.customer_id)) e.customer_id='Выберите клиента';
  if(!d.date) e.date='Укажите дату';
  if(d.comment.length>300) e.comment='Не более 300 символов';
  if(!d.items.length) e.items='Добавьте хотя бы одну позицию';
  d.items.forEach((i,k)=>{
    const m=[];
    if(!i.product_id||!db.find('products',i.product_id)) m.push('выберите номенклатуру');
    if(!Number.isInteger(i.qty)||i.qty<=0) m.push('количество — целое число больше 0');
    if(!(i.price>=0)) m.push('цена не может быть отрицательной');
    if(m.length) e['l'+k]=m.join('; ');
  });
  return e;
}

const can=m=>!!user&&!!ACCESS[m]&&ACCESS[m].includes(user.role);
const need=m=>{ if(!can(m)) throw new AppError('Недостаточно прав для этого действия') };
const agg=()=>{ const m={}; db.all('order_items').forEach(i=>{ const a=m[i.order_id]||(m[i.order_id]={n:0,s:0}); a.n++; a.s+=i.qty*i.price; }); return m; };
const sumOf=id=>(agg()[id]?.s)||0;
const cname=id=>db.find('customers',id)?.name||'—';

function changeStatus(db,id,to,u){
  const o=db.get('orders',id);
  const tr=(TR[o.status]||[]).find(t=>t[0]===to);
  if(!tr) throw new AppError(`Переход «${ST[o.status]}» → «${ST[to]}» не разрешён`);
  if(!tr[2].includes(u.role)) throw new AppError('Недостаточно прав для этого перехода');
  if(to==='shipped'){
    const items=db.all('order_items').filter(i=>i.order_id===id);
    for(const i of items){ const p=db.get('products',i.product_id); if(p.stock<i.qty) throw new AppError(`Недостаточно на складе: ${p.name} (есть ${p.stock}, нужно ${i.qty})`) }
    for(const i of items){ const p=db.get('products',i.product_id); db.update('products',p.id,{stock:p.stock-i.qty}) }
  }
  db.update('orders',id,{status:to});
  db.insert('order_log',{order_id:id,from:o.status,to,user:u.name,at:new Date().toISOString()});
}


let db, user=null, view='dash';
const st={q:'',status:'',sort:'date_desc',cq:'',pq:'',rf:new Date().getFullYear()+'-01-01',rt:today()};

function toast(msg,type='ok'){
  const t=document.createElement('div'); t.className='toast '+type; t.textContent=msg;
  $('#toasts').appendChild(t); setTimeout(()=>t.remove(),3500);
}
const fail=e=>{ if(!(e instanceof AppError)) console.error(e); toast(e instanceof AppError?e.message:'Непредвиденная ошибка: '+e.message,'err') };
function modal(title,html,onOk,okText='Сохранить'){
  document.querySelectorAll('.modal-bg').forEach(x=>x.remove());
  const m=document.createElement('div'); m.className='modal-bg';
  m.innerHTML=`<div class="modal" role="dialog" aria-modal="true"><div class="mh"><b>${esc(title)}</b><button class="x" data-close aria-label="Закрыть">✕</button></div><div class="mb">${html}</div><div class="mf">${onOk?`<button class="btn" data-close>Отмена</button><button class="btn pri" data-ok>${okText}</button>`:'<button class="btn" data-close>Закрыть</button>'}</div></div>`;
  m.addEventListener('click',e=>{
    if(e.target===m||e.target.closest('[data-close]')){ m.remove(); return; }
    if(onOk&&e.target.closest('[data-ok]')){ try{ onOk(m) }catch(err){ fail(err) } }
  });
  document.body.appendChild(m); recalc(); return m;
}
const askConfirm=(text,fn)=>modal('Подтверждение',`<p>${esc(text)}</p>`,m=>{ m.remove(); fn() },'Подтвердить');
function showErrs(m,e){
  m.querySelectorAll('.err').forEach(x=>x.textContent='');
  m.querySelectorAll('.line').forEach((l,k)=>{ l.querySelector('.err').textContent=e['l'+k]||'' });
  for(const k in e){ if(/^l\d+$/.test(k)) continue; const x=m.querySelector(`[data-err="${k}"]`); if(x) x.textContent=e[k]; }
}
const readFields=m=>Object.fromEntries([...m.querySelectorAll('.mb input')].map(x=>[x.name,x.value.trim()]));
const fld=(n,l,v,t='text',r=0)=>`<label>${l}${r?' *':''}<input name="${n}" type="${t}" value="${esc(v)}"><span class="err" data-err="${n}"></span></label>`;
const custForm=c=>fld('name','Наименование',c.name,'text',1)+fld('inn','ИНН (10 или 12 цифр)',c.inn,'text',1)+fld('phone','Телефон',c.phone)+fld('email','E-mail',c.email,'email');
const prodForm=p=>fld('name','Наименование',p.name,'text',1)+fld('sku','Артикул',p.sku,'text',1)+fld('unit','Единица измерения',p.unit||'шт','text',1)+fld('price','Цена, ₽',p.price??0,'number')+fld('stock','Остаток, шт',p.stock??0,'number');

function lineHtml(i={}){
  const opts=db.all('products').map(p=>`<option value="${p.id}" ${p.id===i.product_id?'selected':''}>${esc(p.name)}</option>`).join('');
  return `<div class="line grid4"><select name="product"><option value="">— выберите —</option>${opts}</select><input name="qty" type="number" min="1" step="1" value="${esc(i.qty??1)}"><input name="price" type="number" min="0" step="0.01" value="${esc(i.price??'')}"><button class="btn sm danger" type="button" data-act="rmline">✕</button><div class="err"></div></div>`;
}
function orderForm(o,items){
  const co=db.all('customers').map(c=>`<option value="${c.id}" ${o?.customer_id===c.id?'selected':''}>${esc(c.name)}</option>`).join('');
  const lines=items.length?items:[{}];
  return `<div class="grid2"><label>Клиент *<select name="customer_id"><option value="">— выберите —</option>${co}</select><span class="err" data-err="customer_id"></span></label>
<label>Дата *<input type="date" name="date" value="${esc(o?.date||today())}"><span class="err" data-err="date"></span></label></div>
<label>Комментарий<input name="comment" value="${esc(o?.comment||'')}"></label>
<h4>Позиции</h4><div class="err" data-err="items"></div>
<div class="grid4 muted"><span>Номенклатура</span><span>Кол-во</span><span>Цена, ₽</span><span></span></div>
<div id="lines">${lines.map(l=>lineHtml(l)).join('')}</div>
<button class="btn sm" data-act="addline" type="button">+ Позиция</button>
<p class="total">Итого: <b id="tot">0,00</b> ₽</p>`;
}
function readOrder(m){
  const v=n=>m.querySelector(`[name=${n}]`).value;
  return {
    customer_id:Number(v('customer_id'))||null, date:v('date'), comment:v('comment').trim(),
    items:[...m.querySelectorAll('.line')].map(l=>({
      product_id:Number(l.querySelector('[name=product]').value)||null,
      qty:num(l.querySelector('[name=qty]').value), price:num(l.querySelector('[name=price]').value)
    }))
  };
}
function recalc(){
  const el=$('#tot'); if(!el) return;
  const tot=[...document.querySelectorAll('.line')].reduce((s,l)=>s+(Number(l.querySelector('[name=qty]').value)||0)*(Number(l.querySelector('[name=price]').value)||0),0);
  el.textContent=fmt(tot);
}
function saveOrder(m,id){
  const d=readOrder(m), e=validateOrder(d,db); showErrs(m,e);
  if(Object.keys(e).length) return;
  const head={customer_id:d.customer_id,date:d.date,comment:d.comment};
  if(id){
    if(db.get('orders',id).status!=='new') throw new AppError('Редактировать можно только новый заказ');
    db.update('orders',id,head);
    db.all('order_items').filter(i=>i.order_id===id).forEach(i=>db.remove('order_items',i.id));
    d.items.forEach(i=>db.insert('order_items',{...i,order_id:id}));
  }else{
    const nid=db.insert('orders',{...head,status:'new'});
    d.items.forEach(i=>db.insert('order_items',{...i,order_id:nid}));
    db.insert('order_log',{order_id:nid,from:null,to:'new',user:user.name,at:new Date().toISOString()});
  }
  m.remove(); toast('Заказ сохранён'); render();
}
function saveCust(m,id){
  const d=readFields(m), e=validateCustomer(d,db,id); showErrs(m,e);
  if(Object.keys(e).length) return;
  if(id) db.update('customers',id,d); else db.insert('customers',d);
  m.remove(); toast('Клиент сохранён'); render();
}
function saveProd(m,id){
  const d=readFields(m), e=validateProduct(d,db,id); showErrs(m,e);
  if(Object.keys(e).length) return;
  const row={name:d.name,sku:d.sku,unit:d.unit,price:Number(d.price),stock:Number(d.stock)};
  if(id) db.update('products',id,row); else db.insert('products',row);
  m.remove(); toast('Позиция сохранена'); render();
}
function orderDetails(id){
  const o=db.get('orders',id);
  const items=db.all('order_items').filter(i=>i.order_id===id);
  const log=db.all('order_log').filter(l=>l.order_id===id);
  const acts=(TR[o.status]||[]).filter(t=>t[2].includes(user.role))
    .map(t=>`<button class="btn ${t[0]==='cancelled'?'danger':'pri'}" data-act="to" data-id="${id}" data-to="${t[0]}">${t[1]}</button>`).join(' ');
  return `<p>Клиент: <b>${esc(cname(o.customer_id))}</b> · Дата: ${fdate(o.date)} · Статус: ${badge(o.status)}</p>
${o.comment?`<p class="muted">${esc(o.comment)}</p>`:''}
<div class="tw"><table><thead><tr><th>Номенклатура</th><th class="num">Кол-во</th><th class="num">Цена, ₽</th><th class="num">Сумма, ₽</th></tr></thead><tbody>
${items.map(i=>`<tr><td>${esc(db.find('products',i.product_id)?.name)}</td><td class="num">${i.qty}</td><td class="num">${fmt(i.price)}</td><td class="num">${fmt(i.qty*i.price)}</td></tr>`).join('')}
</tbody></table></div>
<p class="total">Итого: <b>${fmt(sumOf(id))} ₽</b></p>
<h4>Действия</h4>${acts||'<p class="muted">Для вашей роли действий по этому заказу нет</p>'}
<h4>Журнал статусов</h4><ul class="log">${log.map(l=>`<li>${fdate(l.at)}: ${l.from?ST[l.from]+' → ':''}${ST[l.to]} (${esc(l.user)})</li>`).join('')}</ul>`;
}

const ordersRows=()=>{
  const A=agg(), q=st.q.trim().toLowerCase();
  let rows=db.all('orders').filter(o=>(!st.status||o.status===st.status)&&(!q||ordNum(o.id).toLowerCase().includes(q)||cname(o.customer_id).toLowerCase().includes(q)));
  const cmp={
    date_desc:(a,b)=>b.date.localeCompare(a.date)||b.id-a.id,
    date_asc:(a,b)=>a.date.localeCompare(b.date)||a.id-b.id,
    sum_desc:(a,b)=>(A[b.id]?.s||0)-(A[a.id]?.s||0),
    sum_asc:(a,b)=>(A[a.id]?.s||0)-(A[b.id]?.s||0)
  };
  rows.sort(cmp[st.sort]);
  if(!rows.length) return '<tr><td colspan="7" class="muted">Ничего не найдено</td></tr>';
  return rows.map(o=>{
    const a=A[o.id]||{n:0,s:0}, open=o.status==='new'&&can('orders');
    return `<tr><td>${ordNum(o.id)}</td><td>${fdate(o.date)}</td><td>${esc(cname(o.customer_id))}</td><td class="num">${a.n}</td><td class="num">${fmt(a.s)}</td><td>${badge(o.status)}</td><td class="acts"><button class="btn sm" data-act="openorder" data-id="${o.id}">Открыть</button>${open?`<button class="btn sm" data-act="editorder" data-id="${o.id}">Изменить</button><button class="btn sm danger" data-act="delorder" data-id="${o.id}">Удалить</button>`:''}</td></tr>`;
  }).join('');
};
const custRows=()=>{
  const q=st.cq.trim().toLowerCase();
  const rows=db.all('customers').filter(c=>!q||(c.name+' '+c.inn).toLowerCase().includes(q));
  if(!rows.length) return '<tr><td colspan="6" class="muted">Ничего не найдено</td></tr>';
  return rows.map(c=>{
    const n=db.all('orders').filter(o=>o.customer_id===c.id).length;
    return `<tr><td>${esc(c.name)}</td><td>${esc(c.inn)}</td><td>${esc(c.phone)}</td><td>${esc(c.email)}</td><td class="num">${n}</td><td class="acts">${can('customers')?`<button class="btn sm" data-act="editcust" data-id="${c.id}">Изменить</button><button class="btn sm danger" data-act="delcust" data-id="${c.id}">Удалить</button>`:''}</td></tr>`;
  }).join('');
};
const prodRows=()=>{
  const q=st.pq.trim().toLowerCase();
  const rows=db.all('products').filter(p=>!q||(p.name+' '+p.sku).toLowerCase().includes(q));
  if(!rows.length) return '<tr><td colspan="6" class="muted">Ничего не найдено</td></tr>';
  return rows.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.sku)}</td><td>${esc(p.unit)}</td><td class="num">${fmt(p.price)}</td><td class="num">${p.stock} ${p.stock<5?'<span class="badge s-cancelled">мало</span>':''}</td><td class="acts">${can('products')?`<button class="btn sm" data-act="editprod" data-id="${p.id}">Изменить</button><button class="btn sm danger" data-act="delprod" data-id="${p.id}">Удалить</button>`:''}</td></tr>`).join('');
};
function repBody(){
  const ships=db.all('orders').filter(o=>o.status==='shipped'&&(!st.rf||o.date>=st.rf)&&(!st.rt||o.date<=st.rt));
  const ids=new Set(ships.map(o=>o.id));
  const its=db.all('order_items').filter(i=>ids.has(i.order_id));
  const P={}, C={};
  its.forEach(i=>{ const p=P[i.product_id]||(P[i.product_id]={q:0,s:0}); p.q+=i.qty; p.s+=i.qty*i.price; });
  ships.forEach(o=>{ const c=C[o.customer_id]||(C[o.customer_id]={n:0,s:0}); c.n++; c.s+=sumOf(o.id); });
  const tot=its.reduce((s,i)=>s+i.qty*i.price,0);
  const tbl=(head,rows)=>`<div class="tw"><table><thead><tr>${head.map((h,i)=>`<th class="${i?'num':''}">${h}</th>`).join('')}</tr></thead><tbody>${rows||`<tr><td colspan="${head.length}" class="muted">Нет отгрузок за период</td></tr>`}</tbody></table></div>`;
  return `<h3>По номенклатуре</h3>${tbl(['Номенклатура','Кол-во','Сумма, ₽'],Object.entries(P).map(([id,p])=>`<tr><td>${esc(db.find('products',Number(id))?.name)}</td><td class="num">${p.q}</td><td class="num">${fmt(p.s)}</td></tr>`).join(''))}
<h3>По клиентам</h3>${tbl(['Клиент','Заказов','Сумма, ₽'],Object.entries(C).map(([id,c])=>`<tr><td>${esc(cname(Number(id)))}</td><td class="num">${c.n}</td><td class="num">${fmt(c.s)}</td></tr>`).join(''))}
<p class="total">Итого за период: отгружено заказов ${ships.length}, сумма <b>${fmt(tot)} ₽</b></p>`;
}
const PARTIAL={
  orders:()=>{ $('#tbl').innerHTML=ordersRows() },
  customers:()=>{ $('#tbl').innerHTML=custRows() },
  products:()=>{ $('#tbl').innerHTML=prodRows() },
  rep:()=>{ $('#rep').innerHTML=repBody() }
};


const V={
  dash:()=>{
    const os=db.all('orders'), low=db.all('products').filter(p=>p.stock<5);
    const n=s=>os.filter(o=>o.status===s).length;
    const sh=os.filter(o=>o.status==='shipped');
    const rev=sh.reduce((s,o)=>s+sumOf(o.id),0);
    return `<h2>Сводка</h2>
<div class="kpis">
<div class="kpi"><span>Заказов всего</span><b>${os.length}</b></div>
<div class="kpi"><span>В работе</span><b>${n('confirmed')+n('in_production')+n('ready')}</b></div>
<div class="kpi"><span>Отгружено</span><b>${sh.length}</b></div>
<div class="kpi"><span>Выручка по отгрузкам, ₽</span><b>${fmt(rev)}</b></div>
<div class="kpi warn"><span>Позиции с низким остатком</span><b>${low.length}</b></div></div>
<div class="tw"><table><thead><tr><th>Статус</th><th class="num">Заказов</th><th class="num">Сумма, ₽</th></tr></thead><tbody>
${Object.keys(ST).map(s=>{const L=os.filter(o=>o.status===s);return `<tr><td>${badge(s)}</td><td class="num">${L.length}</td><td class="num">${fmt(L.reduce((a,o)=>a+sumOf(o.id),0))}</td></tr>`}).join('')}
</tbody></table></div>
<p class="muted">Низкий остаток (менее 5 шт.): ${low.length?low.map(p=>esc(p.name)+' — '+p.stock+' шт.').join('; '):'нет'}</p>`;
  },
  orders:()=>`<div class="bar"><h2>Заказы</h2>${can('orders')?'<button class="btn pri" data-act="neworder">+ Новый заказ</button>':''}</div>
<div class="tools">
<label>Поиск<input data-f="q" placeholder="Номер или клиент" value="${esc(st.q)}"></label>
<label>Статус<select data-f="status"><option value="">Все</option>${Object.entries(ST).map(([k,v])=>`<option value="${k}" ${st.status===k?'selected':''}>${v}</option>`).join('')}</select></label>
<label>Сортировка<select data-f="sort">${[['date_desc','Дата, новые'],['date_asc','Дата, старые'],['sum_desc','Сумма, больше'],['sum_asc','Сумма, меньше']].map(([k,v])=>`<option value="${k}" ${st.sort===k?'selected':''}>${v}</option>`).join('')}</select></label>
</div>
<div class="tw"><table><thead><tr><th>№</th><th>Дата</th><th>Клиент</th><th class="num">Позиций</th><th class="num">Сумма, ₽</th><th>Статус</th><th></th></tr></thead><tbody id="tbl">${ordersRows()}</tbody></table></div>`,
  customers:()=>`<div class="bar"><h2>Клиенты</h2>${can('customers')?'<button class="btn pri" data-act="newcust">+ Клиент</button>':''}</div>
<div class="tools"><label>Поиск<input data-f="cq" placeholder="Наименование или ИНН" value="${esc(st.cq)}"></label></div>
<div class="tw"><table><thead><tr><th>Наименование</th><th>ИНН</th><th>Телефон</th><th>E-mail</th><th class="num">Заказов</th><th></th></tr></thead><tbody id="tbl">${custRows()}</tbody></table></div>`,
  products:()=>`<div class="bar"><h2>Номенклатура и остатки</h2>${can('products')?'<button class="btn pri" data-act="newprod">+ Позиция</button>':''}</div>
<div class="tools"><label>Поиск<input data-f="pq" placeholder="Наименование или артикул" value="${esc(st.pq)}"></label></div>
<div class="tw"><table><thead><tr><th>Наименование</th><th>Артикул</th><th>Ед.</th><th class="num">Цена, ₽</th><th class="num">Остаток</th><th></th></tr></thead><tbody id="tbl">${prodRows()}</tbody></table></div>`,
  rep:()=>`<h2>Отчёты</h2>
<div class="tools"><label>Отгрузки с<input type="date" data-f="rf" value="${st.rf}"></label><label>по<input type="date" data-f="rt" value="${st.rt}"></label></div>
<div id="rep">${repBody()}</div>`,
  tests:()=>{
    const L=readJSON(TL);
    return `<h2>Проверка приложения</h2>
<p class="muted">Тесты работают с отдельной тестовой копией данных и не меняют рабочие записи. Результат последнего запуска сохраняется в браузере.</p>
<button class="btn pri" data-act="runtests">Запустить тесты</button>
${L?`<h3>Последний запуск ${esc(L.at)}: пройдено ${L.results.filter(r=>r.ok).length} из ${L.results.length}</h3>
<div class="tw"><table><tbody>${L.results.map(r=>`<tr><td>${r.ok?'<span style="color:var(--ok)">✔</span>':'<span style="color:var(--er)">✘</span>'}</td><td>${esc(r.name)}</td><td class="muted">${esc(r.err||'')}</td></tr>`).join('')}</tbody></table></div>`:''}`;
  },
  reset:()=>`<h2>Сброс данных</h2><p class="muted">Восстанавливает демонстрационные данные. Все изменения будут потеряны.</p><button class="btn danger" data-act="reset">Сбросить данные</button>`
};

function loginView(){
  return `<div class="card"><h2>Вход в систему</h2><p class="muted">Выберите пользователя (демо-режим, без пароля)</p>
${db.all('users').map(u=>`<button class="btn wide" data-act="login" data-id="${u.id}">${esc(u.name)} — ${ROLE[u.role]}</button>`).join('')}</div>`;
}
function render(){
  const app=$('#app');
  if(!user){ $('#nav').innerHTML=''; $('#who').innerHTML=''; app.innerHTML=loginView(); return; }
  $('#nav').innerHTML=NAV.filter(n=>!n.only||n.only.includes(user.role))
    .map(n=>`<button class="${view===n.id?'on':''}" data-act="nav" data-view="${n.id}">${n.t}</button>`).join('');
  $('#who').innerHTML=`<span>${esc(user.name)}<small>${ROLE[user.role]}</small></span><button class="btn sm" data-act="logout">Выйти</button>`;
  app.innerHTML=V[view]();
}


const actions={
  login:id=>{ localStorage.setItem(SK,JSON.stringify({id})); user=db.get('users',id); view='dash'; render(); },
  logout:()=>{ localStorage.removeItem(SK); user=null; render(); },
  nav:(_,el)=>{ view=el.dataset.view; render(); },
  neworder:()=>{ need('orders'); modal('Новый заказ',orderForm(null,[]),m=>saveOrder(m,null),'Создать'); },
  openorder:id=>modal('Заказ '+ordNum(id),orderDetails(id)),
  editorder:id=>{
    need('orders'); const o=db.get('orders',id);
    if(o.status!=='new') throw new AppError('Редактировать можно только новый заказ');
    modal('Редактирование '+ordNum(id),orderForm(o,db.all('order_items').filter(i=>i.order_id===id)),m=>saveOrder(m,id));
  },
  delorder:id=>{
    need('orders'); const o=db.get('orders',id);
    if(o.status!=='new') throw new AppError('Удалить можно только новый заказ');
    askConfirm(`Удалить заказ ${ordNum(id)}?`,()=>{ db.remove('orders',id); toast('Заказ удалён'); render(); });
  },
  to:(id,el)=>{
    changeStatus(db,id,el.dataset.to,user);
    document.querySelectorAll('.modal-bg').forEach(m=>m.remove());
    toast('Статус изменён: '+ST[el.dataset.to]); render();
  },
  addline:()=>{ $('#lines').insertAdjacentHTML('beforeend',lineHtml()); recalc(); },
  rmline:(_,el)=>{ el.closest('.line').remove(); recalc(); },
  newcust:()=>{ need('customers'); modal('Новый клиент',custForm({}),m=>saveCust(m,null)); },
  editcust:id=>{ need('customers'); modal('Клиент',custForm(db.get('customers',id)),m=>saveCust(m,id)); },
  delcust:id=>{
    need('customers'); const c=db.get('customers',id);
    askConfirm(`Удалить клиента «${c.name}»?`,()=>{ db.remove('customers',id); toast('Клиент удалён'); render(); });
  },
  newprod:()=>{ need('products'); modal('Новая позиция',prodForm({}),m=>saveProd(m,null)); },
  editprod:id=>{ need('products'); modal('Позиция номенклатуры',prodForm(db.get('products',id)),m=>saveProd(m,id)); },
  delprod:id=>{
    need('products'); const p=db.get('products',id);
    askConfirm(`Удалить позицию «${p.name}»?`,()=>{ db.remove('products',id); toast('Позиция удалена'); render(); });
  },
  runtests:()=>{
    const results=runTests();
    localStorage.setItem(TL,JSON.stringify({at:new Date().toLocaleString('ru-RU'),results}));
    render();
  },
  reset:()=>{
    need('reset');
    askConfirm('Сбросить все данные к демонстрационным? Текущие данные будут удалены.',()=>{
      localStorage.removeItem(DK); db=new DB('main',SEED); toast('Данные сброшены'); render();
    });
  }
};


document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]'); if(!el) return;
  try{ actions[el.dataset.act](el.dataset.id?Number(el.dataset.id):null,el) }catch(err){ fail(err) }
});
const onField=e=>{
  const t=e.target;
  if(t.name==='product'){ const p=db.find('products',Number(t.value)); if(p) t.closest('.line').querySelector('[name=price]').value=p.price; }
  if(['product','qty','price'].includes(t.name)) recalc();
  if(t.dataset.f){ st[t.dataset.f]=t.value; (PARTIAL[view]||(()=>{}))(); }
};
document.addEventListener('input',onField);
document.addEventListener('change',onField);


function runTests(){
  const out=[], K='iskra:test';
  localStorage.removeItem(K);
  const T=(name,fn)=>{ try{ fn(); out.push({name,ok:true}) }catch(e){ out.push({name,ok:false,err:e.message}) } };
  const eq=(a,b,m='')=>{ if(a!==b) throw new Error(`${m} ожидалось ${JSON.stringify(b)}, получено ${JSON.stringify(a)}`) };
  const ok=(c,m='')=>{ if(!c) throw new Error('условие не выполнено '+m) };
  const throws=(f,m='')=>{ let t=false; try{ f() }catch(e){ t=true } ok(t,'(не выброшено исключение '+m+')') };
  try{
    const d=new DB('test',SEED);
    const sales={name:'s',role:'sales'}, wh={name:'w',role:'warehouse'};
    T('БД: начальные данные загружены во все таблицы',()=>{ eq(d.all('users').length,3,'users'); eq(d.all('orders').length,3,'orders'); eq(d.all('order_items').length,4,'items') });
    T('Генерация id: возрастающая последовательность без повторов',()=>{ const a=d.insert('customers',{name:'Тест А',inn:'1234567890'}); const b=d.insert('customers',{name:'Тест Б',inn:'1234567891'}); eq(b,a+1,'id') });
    T('Связи: позиция с несуществующим заказом отклоняется',()=>throws(()=>d.insert('order_items',{order_id:9999,product_id:1,qty:1,price:1}),'items'));
    T('Связи: клиент с заказами не удаляется',()=>throws(()=>d.remove('customers',1),'remove'));
    T('Каскад: удаление заказа удаляет позиции и журнал',()=>{
      const id=d.insert('orders',{customer_id:2,date:'2026-01-01',status:'new'});
      d.insert('order_items',{order_id:id,product_id:1,qty:1,price:1});
      d.insert('order_log',{order_id:id,from:null,to:'new',user:'t',at:''});
      d.remove('orders',id);
      eq(d.all('order_items').filter(i=>i.order_id===id).length,0,'items'); eq(d.all('order_log').filter(i=>i.order_id===id).length,0,'log');
    });
    T('Обновление записи сохраняется',()=>{ d.update('products',1,{price:900}); eq(d.get('products',1).price,900) });
    T('Сохранение между сеансами: новый экземпляр видит данные',()=>{ const id=d.insert('products',{name:'Персист',sku:'P-1',unit:'шт',price:1,stock:1}); const d2=new DB('test',SEED); eq(d2.get('products',id).name,'Персист') });
    T('Валидация ИНН: короткий ИНН отклоняется, корректный принимается',()=>{ ok(validateCustomer({name:'Абв',inn:'123'},d,null).inn,'short'); eq(validateCustomer({name:'Абв',inn:'1234567890',phone:'',email:''},d,null).inn,undefined,'valid') });
    T('Валидация ИНН: повтор ИНН у другого клиента отклоняется',()=>ok(validateCustomer({name:'Абв',inn:'3325000001'},d,null).inn,'dup'));
    T('Валидация заказа: количество 0 и пустой клиент отклоняются',()=>{ const e=validateOrder({customer_id:null,date:'2026-01-01',comment:'',items:[{product_id:1,qty:0,price:1}]},d); ok(e.customer_id,'cust'); ok(e.l0,'qty') });
    T('Расчёт суммы заказа',()=>{ const id=d.insert('orders',{customer_id:1,date:'2026-01-01',status:'new'}); d.insert('order_items',{order_id:id,product_id:1,qty:2,price:850}); d.insert('order_items',{order_id:id,product_id:4,qty:3,price:100}); const s=d.all('order_items').filter(i=>i.order_id===id).reduce((a,i)=>a+i.qty*i.price,0); eq(s,2000) });
    T('Переход: кладовщик не может подтвердить новый заказ',()=>{ throws(()=>changeStatus(d,3,'confirmed',wh),'role') });
    T('Переход: менеджер подтверждает новый заказ и пишется журнал',()=>{ const id=d.insert('orders',{customer_id:1,date:'2026-01-01',status:'new'}); changeStatus(d,id,'confirmed',sales); eq(d.get('orders',id).status,'confirmed'); ok(d.all('order_log').some(l=>l.order_id===id&&l.to==='confirmed'),'log') });
    T('Недопустимый переход отклоняется (отгружен → новый)',()=>throws(()=>changeStatus(d,1,'new',sales),'bad'));
    T('Отгрузка уменьшает остаток на складе',()=>{
      const id=d.insert('orders',{customer_id:1,date:'2026-01-01',status:'ready'}); d.insert('order_items',{order_id:id,product_id:3,qty:2,price:1});
      const before=d.get('products',3).stock; changeStatus(d,id,'shipped',wh); eq(d.get('products',3).stock,before-2,'stock');
    });
    T('Отгрузка при нехватке остатка отклоняется без изменений',()=>{
      const id=d.insert('orders',{customer_id:1,date:'2026-01-01',status:'ready'}); d.insert('order_items',{order_id:id,product_id:2,qty:50,price:1});
      throws(()=>changeStatus(d,id,'shipped',wh),'stock'); eq(d.get('products',2).stock,4,'stock'); eq(d.get('orders',id).status,'ready','status');
    });
    T('Экранирование HTML в выводе',()=>eq(esc('<b>"x"</b>'),'&lt;b&gt;&quot;x&quot;&lt;/b&gt;'));
  }finally{
    localStorage.removeItem(K);
  }
  return out;
}


db=new DB('main',SEED);
if(!db.persist) setTimeout(()=>toast('Хранилище браузера недоступно: данные не сохранятся после перезагрузки','err'),300);
{
  const s=readJSON(SK);
  try{ user=s?db.find('users',s.id):null }catch(e){ user=null }
}
render();


(() => {
const form=document.getElementById('sup');
const rules={
  company:v=>v.trim().length>=2||'Укажите название организации',
  person:v=>v.trim().length>=2||'Укажите контактное лицо',
  phone:v=>/^\+7\s?\(?\d{3}\)?\s?\d{3}-?\d{2}-?\d{2}$/.test(v.trim())||'Формат: +7 (___) ___-__-__',
  email:v=>/^\S+@\S+\.\S+$/.test(v.trim())||'Некорректный e-mail',
  material:v=>v.trim().length>=2||'Укажите материал',
  offer:v=>v.trim().length>=10||'Опишите предложение подробнее (от 10 символов)'
};
form.addEventListener('submit',e=>{
  e.preventDefault();
  let first=null, valid=true;
  for(const name in rules){
    const wrap=form.querySelector(`[data-f="${name}"]`);
    const input=wrap.querySelector('[name]');
    const res=rules[name](input.value);
    wrap.classList.toggle('bad',res!==true);
    wrap.querySelector('.err').textContent=res===true?'':res;
    if(res!==true){ valid=false; first=first||input; }
  }
  if(!valid){ first.focus(); document.getElementById('ok').style.display='none'; return; }
  document.getElementById('ok').style.display='block';
  form.reset();
});
form.addEventListener('input',e=>{
  const wrap=e.target.closest('[data-f]'); if(!wrap) return;
  wrap.classList.remove('bad'); wrap.querySelector('.err').textContent='';
});

})();

document.querySelectorAll('[data-page]').forEach(b => b.addEventListener('click', () => {
  const p = b.dataset.page;
  document.getElementById('page-sys').hidden = p !== 'sys';
  document.getElementById('page-site').hidden = p !== 'site';
  document.querySelectorAll('[data-page]').forEach(x => x.classList.toggle('on', x === b));
  window.scrollTo(0, 0);
}));
