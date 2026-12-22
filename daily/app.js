import {startDashboard} from './core/dashboard-core.js?v=20261222trend1';
import w from '../config/w.js';
import cpr from '../config/cpr.js';
import orange from '../config/orange.js';
import {loadReportRegistry,dailyConfigsFromRegistry} from '../core/runtime-registry.js?v=20261004finish';
import {ensureSession,getAccessToken,makeAuthedFetch,mountAuthBadge} from '../shared/auth-dev.js?v=20261012authpathfix1';
const session=await ensureSession();
const accessToken=await getAccessToken();
const authedFetch=makeAuthedFetch({onAccessDenied:()=>{document.getElementById('load')?.classList.add('hide');const errEl=document.getElementById('err');if(errEl){errEl.classList.remove('hide');errEl.textContent='Нет доступа к этому кабинету для вашей учётной записи.';}}});
import { getSupabase as getMembershipClient } from '../shared/supabase-client-dev.js?v=20261012authpathfix1';
const {data:myOrgs,error:accessError}=await (await getMembershipClient()).rpc('my_dashboard_tenants_v3');
if(accessError||!Array.isArray(myOrgs)||!myOrgs.length){document.body.textContent='Не удалось подтвердить доступ к организациям. Повторите вход.';throw Error('No authorized organizations');}
const initialQuery=new URLSearchParams(location.search);
const requestedTenant=myOrgs.includes(initialQuery.get('tenant'))?initialQuery.get('tenant'):myOrgs.includes('W')?'W':myOrgs[0];
const initialResponse=authedFetch('https://tcefrvybgulcwwsdarcw.supabase.co/functions/v1/dashboard-data-auth-dev?tenant='+requestedTenant+'&format=columnar',{cache:'no-cache'});
initialResponse.catch(()=>{});
let configs={W:w,CPR:cpr,ORANGE:orange};
try{const runtime=dailyConfigsFromRegistry(await loadReportRegistry(),configs);if(Object.keys(runtime).length)configs=runtime}catch(error){console.warn('Report registry unavailable',error.message)}
configs=Object.fromEntries(Object.entries(configs).filter(([id])=>myOrgs.includes(id)));
const query=new URLSearchParams(location.search),tenant=configs[requestedTenant]?requestedTenant:Object.keys(configs)[0];
if(!tenant){document.body.textContent='Дневной отчёт пока недоступен.';throw Error('No daily report')}
// The registry supplies display metadata (names/accounts) only. The actual data_url is
// always the authorized endpoint, regardless of what data_url the registry (or any
// future runtime config) happens to carry — a tenant's snapshot is never fetched from
// the public, unauthenticated dashboard-data-dev23 endpoint from this page.
const AUTH_DATA_BASE='https://tcefrvybgulcwwsdarcw.supabase.co/functions/v1/dashboard-data-auth-dev';
const config={...configs[tenant],data_url:AUTH_DATA_BASE+'?tenant='+tenant+"&format=columnar",data_headers:{Authorization:'Bearer '+accessToken},theme:{accent:'#355846'},onRender:paint,data_response:tenant===requestedTenant?initialResponse:null};
const $=id=>document.getElementById(id),num=v=>Number(v||0),fmt=v=>v==null?'—':new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(num(v)),money=v=>fmt(v)+' ₽';
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const pct=(a,b)=>a==null||b==null?null:num(b)?(num(a)/num(b)-1)*100:null;
const delta=v=>v==null?'<span class="muted">Нет сопоставимой истории</span>':'<span class="'+(v<0?'negative':'positive')+'">'+(v<0?'↓ ':'↑ ')+Math.abs(v).toFixed(1)+'%</span>';
const date=v=>String(v||'').slice(8,10)+'.'+String(v||'').slice(5,7);
let view,focus='all',breakdown=null,limit=25,lastFocus;const skuLocal={masterCategory:'ALL',marketplace:'ALL',brand:'ALL',stock:'ALL',q:''};let skuSort={key:'gmv',dir:'desc'};
let buyoutData=null;
const pending=startDashboard(config); // Shared calculations, canonical SKU mapping and SKU card economics.
mountAuthBadge();
const shell=document.querySelector('.shell'),header=document.querySelector('.header');
header.innerHTML='<div><div class="eyebrow">АНАЛИТИКА ПРОДАЖ</div><h1>'+esc(config.display_name)+' · Ежедневный отчёт <span class="live-badge">● LIVE</span></h1><p class="muted">Оперативная динамика по маркетплейсам и товарам <span id="dataAsOf" class="data-as-of"></span></p></div><nav class="view-switch" aria-label="Вид отчёта"><span aria-current="page">По дням</span><a id="weeklyLink" href="../weekly/?tenant='+tenant+'">По неделям</a><a id="monthlyLink" href="../monthly/?tenant='+tenant+'">По месяцам</a></nav>';
const coreStatus=document.createElement('span');coreStatus.id='status';coreStatus.hidden=true;header.append(coreStatus);
const toolbar=document.querySelector('.toolbar'),organization=document.createElement('div');
organization.innerHTML='<label for="organization">Организация</label><select id="organization">'+Object.entries(configs).map(([id,c])=>'<option value="'+id+'" '+(id===tenant?'selected':'')+'>'+esc(c.display_name)+'</option>').join('')+'</select>';
toolbar.prepend(organization);
// Organization picker only when the viewer has access to more than one organization (admin); access itself is enforced server-side.
organization.hidden=Object.keys(configs).length<2;
// The cabinet select stays in the main toolbar and is hidden by core when only one exists.
const coreSearch=$('q').parentElement;coreSearch.hidden=true;$('q').value='';
const periodControl=$('days').parentElement;toolbar.append(periodControl); // Move period after category.
toolbar.className='toolbar visual-filters';
$('organization').onchange=()=>{const url=new URL(location.href);url.searchParams.set('tenant',$('organization').value);location.assign(url)};
// A previously persisted ?period=14 was the old default, not a deliberate new selection.
// Use 30 on initial load; the dropdown remains fully interactive afterwards.
$('days').value='30';
const status=document.createElement('div');status.className='state-strip';status.innerHTML='<div id="dailyContext"></div><span id="liveContext"></span>';document.querySelector('#kpis').after(status);
const trend=document.querySelector('.trend-card');trend.querySelector('.ttl').textContent='Динамика заказов';
const opt=document.createElement('option');opt.value='orders';opt.textContent='Заказы';$('trendMode').append(opt);
const breakdownPanel=document.createElement('section');breakdownPanel.className='card pad breakdown-panel';breakdownPanel.innerHTML='<div class="section-head"><div><h2>Где формируется оборот</h2><p class="muted">Доля и вклад основных направлений</p></div><div class="seg" id="breakdownSwitch"><button type="button" class="active" data-breakdown="market">Маркетплейсы</button><button type="button" data-breakdown="category">Мастер-категории</button></div></div><div id="breakdownCards"></div>';
const overview=document.createElement('div');overview.className='sales-overview';trend.before(overview);overview.append(trend,breakdownPanel);
// Keep the core DOM contract for every filter and card control, including hidden analysis tables.
$('trendSummary').hidden=true;
const panels=[...document.querySelectorAll('.work-left > .card')];panels.slice(0,3).forEach(p=>p.hidden=true);
const skuPanel=panels.at(-1);skuPanel.classList.add('visual-products');skuPanel.querySelector('.desc').innerHTML='Один список товаров для анализа продаж, рисков и динамики <span id="cnt" hidden></span>';
const controls=document.createElement('div');controls.className='product-controls sku-workspace-controls';controls.innerHTML='<div class="focus-tabs" id="focusTabs"></div><div class="sku-local-title">Фильтры списка SKU</div><div class="sku-local-toolbar"><label>Мастер-категория<select id="skuMaster"><option value="ALL">Все мастер-категории</option></select></label><label>Маркетплейс<select id="skuMarket"><option value="ALL">Все маркетплейсы</option></select></label><label>Бренд<select id="skuBrand"><option value="ALL">Все бренды</option></select></label><label>Остаток<select id="skuStock"><option value="ALL">Все остатки</option><option value="zero">Нет остатка</option><option value="lt14">До 14 дней</option><option value="lt30">До 30 дней</option><option value="gt30">Более 30 дней</option><option value="positive">Есть остаток</option></select></label><label class="sku-local-search">Поиск<input id="skuSearch" type="text" autocomplete="off" placeholder="Артикул, SKU или название"></label></div>';
skuPanel.querySelector('.section-head').after(controls);
const footer=document.createElement('div');footer.className='table-footer';footer.innerHTML='<span id="tableCount"></span><button type="button" id="showMore">Показать ещё</button>';skuPanel.append(footer);$('allSkuLimit').hidden=true;
const detail=$('detail'),right=document.querySelector('.work-right');right.hidden=true;
const drawer=document.createElement('dialog');drawer.id='productDrawer';drawer.setAttribute('aria-label','Карточка товара');drawer.innerHTML='<div class="drawer-head"><span class="eyebrow">КАРТОЧКА ТОВАРА</span><button type="button" id="drawerClose" aria-label="Закрыть карточку">✕</button></div><div class="drawer-scroll"></div>';drawer.lastElementChild.append(detail);$('app').append(drawer);
const originalOpen=globalThis.openSku;globalThis.openSku=key=>{originalOpen(key);if(!drawer.open){lastFocus=document.activeElement;drawer.showModal();document.body.classList.add('drawer-open');$('drawerClose').focus()}};
$('drawerClose').onclick=()=>drawer.close();drawer.addEventListener('click',e=>{if(e.target===drawer){const b=drawer.getBoundingClientRect();if(e.clientX<b.left||e.clientY<b.top||e.clientX>b.right||e.clientY>b.bottom)drawer.close()}});
drawer.addEventListener('close',()=>{document.body.classList.remove('drawer-open');lastFocus?.focus()});
function defaultSkuSort(f){return f==='risk'?'problemImpact':f==='up'?'growthGmv':f==='down'?'lostGmv':'gmv'}
$('focusTabs').onclick=e=>{const b=e.target.closest('[data-focus]');if(!b)return;focus=b.dataset.focus;limit=25;skuSort={key:defaultSkuSort(focus),dir:'desc'};renderSkuTable(view)};
$('breakdownSwitch').onclick=e=>{const b=e.target.closest('[data-breakdown]');if(!b)return;breakdown=b.dataset.breakdown;renderBreakdown(view)};
$('showMore').onclick=()=>{limit+=25;renderSkuTable(view)};
for(const [id,key] of [['skuMaster','masterCategory'],['skuMarket','marketplace'],['skuBrand','brand'],['skuStock','stock']])$(id).onchange=()=>{skuLocal[key]=$(id).value;limit=25;renderSkuTable(view)};
$('skuSearch').oninput=()=>{skuLocal.q=$('skuSearch').value.trim().toLowerCase();limit=25;renderSkuTable(view)};
$('allSkuHead').onclick=e=>{const b=e.target.closest('[data-sort]');if(!b)return;const key=b.dataset.sort;skuSort={key,dir:skuSort.key===key&&skuSort.dir==='desc'?'asc':'desc'};renderSkuTable(view)};
shell.insertAdjacentHTML('beforeend','<footer class="page-footer"><span>Данные из текущих сохранённых отчётов V2</span>'+({ORANGE:'../',W:'../w.html',CPR:'../cpr.html'}[tenant]?'<a href="'+{ORANGE:'../',W:'../w.html',CPR:'../cpr.html'}[tenant]+'">Открыть прежний ежедневный дашборд ↗</a>':'')+'</footer>');
await pending;
function showBuyouts(data){
 const panel=$('dailyBuyouts');if(!panel||!data)return;
 const f=data.filters;
 panel.hidden=true;panel.textContent='';
 if(!['ALL','OZON'].includes(f.marketplace)||!data.currentDates.some(d=>d>='2026-09-01'))return;
 if(!Array.isArray(buyoutData)){if(buyoutData===false){panel.hidden=false;panel.textContent='Не удалось загрузить выкупы Ozon.'}return}
 const dates=new Set(data.currentDates);
 const productFilter=!!f.q||[f.brand,f.masterCategory,f.category].some(v=>v&&v!=='ALL');
 const visible=new Set(data.skuRows.filter(x=>(x.marketplace||'OZON')==='OZON').map(x=>[x.report_date,x.cabinet||(['W','CPR'].includes(tenant)?tenant:''),x.sku].join('|')));
 let units=0,sales=0,paid=0;
 for(const [date,acc,sku,n,v,p,cab] of buyoutData){
  if(!dates.has(date)||(f.cab!=='ALL'&&f.cab!==cab))continue;
  if(productFilter&&!visible.has([date,cab,sku].join('|')))continue;
  units+=Number(n);sales+=Number(v);paid+=Number(p)
 }
 if(!units)return;
 panel.hidden=false;
 panel.textContent='Выкупы Ozon по дате заказа · '+fmt(units)+' шт. · по цене продавца '+money(sales)+' · начислено '+money(paid)+' до логистики и других расходов. В оборот повторно не добавляются.';
}
if($('dailyContext')){
 const panel=document.createElement('div');panel.id='dailyBuyouts';panel.className='muted';panel.hidden=true;
 $('dailyContext').parentElement.after(panel);
 (async()=>{try{const {data,error}=await (await getMembershipClient()).rpc('margix_daily_buyouts_v1',{p_tenant:tenant});buyoutData=error?false:data}catch{buyoutData=false}showBuyouts(view)})();
}
document.title=config.display_name+' · Ежедневный отчёт';
function renderBreakdown(data){
 if(!data)return;
 const c=data.current;
 const activeMarkets=new Set((data.skuRows||[]).filter(r=>num(r.gmv)!==0||num(r.units)!==0).map(r=>r.marketplace));
 const breakdownMode=breakdown??((data.filters.marketplace!=='ALL'||activeMarkets.size===1)?'category':'market');
 const groups=new Map();
 for(const r of data.skuRows){const key=breakdownMode==='market'?r.marketplace:(r.master_category||'Без мастер-категории');const g=groups.get(key)||{gmv:0,units:0};g.gmv+=num(r.gmv);g.units+=num(r.units);groups.set(key,g)}
 const marketNames={OZON:'Ozon',WB:'Wildberries',YANDEX:'Яндекс Маркет'};
 breakdownPanel.dataset.breakdownView=breakdownMode;
 const items=breakdownMode==='market'?data.marketTotals.filter(g=>data.filters.marketplace==='ALL'||g.marketplace===data.filters.marketplace).map(g=>[g.marketplace,g]):[...groups].sort((a,b)=>b[1].gmv-a[1].gmv);
 if(breakdownMode==='category'){
  const total=items.reduce((acc,[,g])=>({gmv:acc.gmv+g.gmv,units:acc.units+g.units}),{gmv:0,units:0});
  const share=v=>total.gmv?(v/total.gmv*100).toFixed(1)+'%':'0%';
  const rows=items.map(([key,g])=>'<div class="category-line"><div class="category-line-top"><span class="category-name" title="'+esc(key)+'">'+esc(key)+'</span><strong>'+money(g.gmv)+'</strong></div><div class="category-line-meta"><span>'+share(g.gmv)+' оборота</span><span>'+fmt(g.units)+' шт · '+(g.units?money(g.gmv/g.units):'—')+' / шт</span></div><div class="category-line-track"><i style="width:'+Math.max(0,Math.min(100,total.gmv?g.gmv/total.gmv*100:0))+'%"></i></div></div>').join('');
  $('breakdownCards').innerHTML=items.length?'<div class="category-lines"><div class="category-lines-scroll" tabindex="0" aria-label="Список категорий">'+rows+'</div><div class="category-total"><div class="category-line-top"><b>Итого</b><strong>'+money(total.gmv)+'</strong></div><div class="category-line-meta"><span>100% оборота</span><span>'+fmt(total.units)+' шт · '+(total.units?money(total.gmv/total.units):'—')+' / шт</span></div></div></div>':'<p class="muted">Нет данных за выбранный период</p>';
 }else{
  $('breakdownCards').innerHTML=items.map(([key,g])=>'<article class="breakdown-card"><div><span class="market-icon '+esc(key.toLowerCase())+'">'+esc(key.slice(0,2))+'</span><b>'+esc(marketNames[key]||key)+'</b><small>'+(c.gmv?(g.gmv/c.gmv*100).toFixed(1):'0')+'% оборота</small></div><strong>'+money(g.gmv)+'</strong><div class="progress"><i style="width:'+Math.max(0,Math.min(100,c.gmv?g.gmv/c.gmv*100:0))+'%"></i></div><p>'+fmt(g.units)+' шт <span>'+(g.units?money(g.gmv/g.units):'—')+' / шт</span></p></article>').join('')||'<p class="muted">Нет данных за выбранный период</p>';
 }
 for(const b of $('breakdownSwitch').querySelectorAll('button'))b.classList.toggle('active',b.dataset.breakdown===breakdownMode);
}

function marketLabel(v){return v==='OZON'?'Ozon':v==='WB'?'Wildberries':v==='YANDEX'?'Яндекс Маркет':v}
function fillSkuLocalOptions(data){
 const dims=(data?.payload?.dimensions||[]);
 const values=key=>[...new Set(dims.map(d=>String(d[key]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'));
 const setOptions=(id,vals,all,labelFn=v=>v)=>{
   const el=$(id),current=skuLocal[{skuMaster:'masterCategory',skuMarket:'marketplace',skuBrand:'brand'}[id]]||'ALL';
   el.innerHTML='<option value="ALL">'+all+'</option>'+vals.map(v=>'<option value="'+esc(v)+'">'+esc(labelFn(v))+'</option>').join('');
   el.value=vals.includes(current)?current:'ALL';
   const key={skuMaster:'masterCategory',skuMarket:'marketplace',skuBrand:'brand'}[id];skuLocal[key]=el.value;
 };
 setOptions('skuMaster',values('master_category'),'Все мастер-категории');
 setOptions('skuMarket',values('marketplace'),'Все маркетплейсы',marketLabel);
 setOptions('skuBrand',values('brand'),'Все бренды');
}
function matchesSkuSearch(a){return !skuLocal.q||((a.article||'')+' '+(a.canonical_sku||'')+' '+(a.sku||'')+' '+(a.product_name||'')).toLowerCase().includes(skuLocal.q)}
function stockMatches(a){return skuLocal.stock==='ALL'
 ||(skuLocal.stock==='zero'&&a.stockQty===0)
 ||(skuLocal.stock==='positive'&&a.stockQty>0)
 ||(skuLocal.stock==='lt14'&&a.stockQty>0&&a.stockDays!=null&&a.stockDays<=14)
 ||(skuLocal.stock==='lt30'&&a.stockQty>0&&a.stockDays!=null&&a.stockDays<=30)
 ||(skuLocal.stock==='gt30'&&a.stockQty>0&&a.stockDays!=null&&a.stockDays>30)}
function sortValue(a,key){
 if(key==='delta')return a.risk?.gmvPct==null?-Infinity:num(a.risk.gmvPct);
 if(key==='stockQty')return a.stockQty==null?-Infinity:num(a.stockQty);
 if(key==='drr')return a.drr==null?(a.adSpend?0:-Infinity):num(a.drr);
 return num(a[key]);
}
function renderSkuTable(data){
 if(!data||typeof globalThis.getDailySkuWorkspace!=='function')return;
 const ws=globalThis.getDailySkuWorkspace({masterCategory:skuLocal.masterCategory,marketplace:skuLocal.marketplace,brand:skuLocal.brand});
 const qFilter=arr=>arr.filter(matchesSkuSearch);
 const allBeforeStock=qFilter(ws.skus||[]);
 const zeroCount=allBeforeStock.filter(a=>a.stockQty===0).length;
 const under14=allBeforeStock.filter(a=>a.stockQty>0&&a.stockDays!=null&&a.stockDays<=14).length;
 const under30=allBeforeStock.filter(a=>a.stockQty>0&&a.stockDays!=null&&a.stockDays<=30).length;
 const over30=allBeforeStock.filter(a=>a.stockQty>0&&a.stockDays!=null&&a.stockDays>30).length;
 const positive=allBeforeStock.filter(a=>a.stockQty>0).length;
 const stockSel=$('skuStock');for(const [value,label] of [['ALL','Все остатки'],['zero','Нет остатка · '+zeroCount],['lt14','До 14 дней · '+under14],['lt30','До 30 дней · '+under30],['gt30','Более 30 дней · '+over30],['positive','Есть остаток · '+positive]]){const o=[...stockSel.options].find(x=>x.value===value);if(o)o.textContent=label}
 const common=arr=>qFilter(arr||[]).filter(stockMatches);
 const skus=common(ws.skus),problemSkus=common(ws.problemSkus),growthSkus=common(ws.growthSkus),declineSkus=common(ws.declineSkus);
 const counts={all:skus.length,top:Math.min(25,skus.filter(s=>s.units>=2).length),risk:problemSkus.length,up:growthSkus.length,down:declineSkus.length};
 const adOnly=(ws.adOnly||[]).filter(a=>!skuLocal.q||[a.article,a.tech_id,a.product_name].some(v=>String(v||'').toLowerCase().includes(skuLocal.q.toLowerCase())));counts.adonly=adOnly.length;
 if(focus==='adonly'&&!adOnly.length)focus='all';
 $('focusTabs').innerHTML=[['all','Все'],['top','Топ по обороту'],['risk','Проблемные'],['up','Рост'],['down','Падение']].concat(adOnly.length?[['adonly','Реклама без заказов']]:[]).map(([id,label])=>'<button type="button" data-focus="'+id+'" aria-pressed="'+(focus===id)+'" class="'+(focus===id?'active':'')+'">'+label+' <span>'+counts[id]+'</span></button>').join('');
 if(focus==='adonly'){
  // Advertising view only: SKUs with ad spend and no orders in the period. Not part of any sales / finance figure on the page.
  const mkName=m=>m==='OZON'?'Ozon':m==='WB'?'WB':m;
  $('allSkuHead').innerHTML='<th>Товар / SKU</th><th>Маркетплейсы</th><th class="r">Оборот</th><th class="r">Заказано</th><th class="r">Ср. цена · Δ</th><th class="r">Реклама</th><th class="r">Остаток</th><th class="r">К прошлому периоду</th><th>Статус</th>';
  $('rows').innerHTML=adOnly.slice(0,limit).map(a=>'<tr><td><div class="product-cell"><span class="monogram">'+esc((a.article||a.tech_id||'SKU').slice(0,2))+'</span><div><b>'+esc(a.article||'—')+'</b><small>'+(a.marketplace==='WB'?'nmID ':'SKU ')+esc(a.tech_id||'—')+(a.article?'':' · артикул не найден')+(a.product_name?' · '+esc(a.product_name):'')+'</small></div></div></td><td>'+esc(mkName(a.marketplace)+(a.cabinet?' · '+a.cabinet:''))+'</td><td class="r">—</td><td class="r">0 шт</td><td class="r">—</td><td class="r"><b>'+(a.adEstimate?'≈ ':'')+money(a.adSpend)+'</b><small class="ad-spend">'+fmt(a.adShows)+' показов · '+fmt(a.adClicks)+' кликов'+(a.adOrders?' · '+fmt(a.adOrders)+' рекл. заказ.':'')+'</small></td><td class="r">—</td><td class="r">—</td><td><span class="risk-chip">Без заказов</span></td></tr>').join('')||'<tr><td colspan="9" class="empty">Нет товаров по выбранным фильтрам</td></tr>';
  $('tableCount').innerHTML='Показано '+Math.min(limit,adOnly.length)+' из '+adOnly.length+' SKU с рекламой без заказов <span class="sku-scope-summary">· Расход '+money(adOnly.reduce((t,a)=>t+num(a.adSpend),0))+' · не входит в обороты и экономику списка</span>';
  $('showMore').hidden=limit>=adOnly.length;
  return;
 }
 let list=focus==='down'?declineSkus:focus==='up'?growthSkus:focus==='risk'?problemSkus:skus.filter(a=>focus==='top'?a.units>=2:true);
 const sortKey=skuSort.key||defaultSkuSort(focus),dir=skuSort.dir==='asc'?1:-1;
 list=[...list].sort((a,b)=>{const av=sortValue(a,sortKey),bv=sortValue(b,sortKey);return av===bv?num(b.gmv)-num(a.gmv):(av-bv)*dir});
 if(focus==='top')list=list.slice(0,25);
 const arrow=key=>skuSort.key===key?(skuSort.dir==='asc'?' ↑':' ↓'):'';
 const dynKey=focus==='down'?'lostGmv':focus==='up'?'growthGmv':focus==='risk'?'problemImpact':'delta';
 const dynLabel=focus==='down'?'Потеря оборота':focus==='up'?'Прирост оборота':focus==='risk'?'Приоритет ₽':'К прошлому периоду';
 $('allSkuHead').innerHTML='<th>Товар / SKU</th><th>Маркетплейсы</th><th class="r"><button class="th-sort" data-sort="gmv">Оборот'+arrow('gmv')+'</button></th><th class="r"><button class="th-sort" data-sort="units">Заказано'+arrow('units')+'</button></th><th class="r"><button class="th-sort" data-sort="price">Ср. цена · Δ'+arrow('price')+'</button></th><th class="r"><button class="th-sort" data-sort="drr">Реклама'+arrow('drr')+'</button></th><th class="r"><button class="th-sort" data-sort="stockQty">Остаток'+arrow('stockQty')+'</button></th><th class="r"><button class="th-sort" data-sort="'+dynKey+'">'+dynLabel+arrow(dynKey)+'</button></th><th>Статус</th>';
 $('rows').innerHTML=list.slice(0,limit).map(a=>'<tr class="click" data-key="'+esc(a.key)+'" tabindex="0" aria-label="Открыть '+esc(a.product_name||a.article)+'"><td><div class="product-cell"><span class="monogram">'+esc((a.article||a.sku||'SKU').slice(0,2))+'</span><div><b>'+esc(a.article||a.canonical_sku||a.sku)+'</b><small>SKU '+esc(a.sku||'—')+' · '+esc(a.product_name||'Без названия')+'</small></div></div></td><td><span title="'+esc(a.channels)+'">'+esc(a.channels)+'</span></td><td class="r"><b>'+money(a.gmv)+'</b></td><td class="r">'+fmt(a.units)+' шт</td><td class="r">'+money(a.price)+(a.pricePct!=null&&Math.abs(a.pricePct)>=1?'<small class="price-delta">'+(a.pricePct>0?'↑ ':'↓ ')+Math.abs(a.pricePct).toFixed(1)+'%</small>':'')+'</td><td class="r">'+(a.adSpend!=null?'<span class="'+(a.drr!=null&&a.drr>15?'drr-high':'')+'">ДРР '+(a.adEstimate?'≈ ':'')+(a.drr==null?'—':a.drr>0&&a.drr<0.1?'<0,1%':a.drr.toFixed(1)+'%')+'</span><small class="ad-spend">'+(a.adEstimate?'≈ ':'')+money(a.adSpend)+(!a.adDays?' · ДРР: нет полного покрытия':a.adDays<a.adTotal?' · ДРР за '+a.adDays+' из '+a.adTotal+' дн.':'')+(a.adEstimate?' · вкл. оценку ОЗЗ':'')+'</small>':'<span class="muted">—</span>')+'</td><td class="r">'+(a.stockQty==null?'—':fmt(a.stockQty)+' шт'+(a.stockDays==null?'':'<small class="stock-days-sub">'+a.stockDays.toFixed(1)+' дн</small>'))+'</td><td class="r">'+(focus==='down'?'<b class="negative">−'+money(a.lostGmv)+'</b><small class="drop-pct">'+(a.risk.gmvPct==null?'—':a.risk.gmvPct.toFixed(1)+'%')+'</small>':focus==='up'?'<b class="positive">+'+money(a.growthGmv)+'</b><small class="drop-pct">'+(a.risk.gmvPct==null?'—':'+'+a.risk.gmvPct.toFixed(1)+'%')+'</small>':focus==='risk'?'<b>'+money(a.problemImpact)+'</b>':delta(a.risk.gmvPct))+'</td><td><span class="risk-chip '+esc(a.risk.cls)+'" title="'+esc(a.risk.reasons.join(' · '))+'">'+esc(a.risk.label)+'</span></td></tr>').join('')||'<tr><td colspan="9" class="empty">Нет товаров по выбранным фильтрам</td></tr>';
 const sliceGmv=skus.reduce((sum,a)=>sum+num(a.gmv),0),share=ws.orgGmv?sliceGmv/ws.orgGmv*100:0;
 $('tableCount').innerHTML='Показано '+Math.min(limit,list.length)+' из '+list.length+' SKU <span class="sku-scope-summary">· В срезе '+skus.length+' SKU · '+money(sliceGmv)+' · '+share.toFixed(1)+'% общего оборота</span>';
 $('showMore').hidden=limit>=list.length;
}
function paint(data){
 if(!data||!$('focusTabs'))return;view=data;showBuyouts(data);
 const {current:c,previous:p,skus,currentDates:days,live,payload}=data;
 const problemSkus=data.problemSkus||skus.filter(a=>a.risk.level>0),risks=problemSkus,critical=problemSkus.filter(a=>a.risk.level===3).length;
 const ads=typeof globalThis.getPeriodAdTotals==='function'?globalThis.getPeriodAdTotals():{spend:0,sources:[]};
 const soldArts=new Set(skus.map(a=>String(a.article||'').toLowerCase()));
 const stockedIdle=new Set((payload.stocks||[]).filter(s=>num(s.total_stock)>0&&!soldArts.has(String(s.offer_id||'').toLowerCase())).map(s=>String(s.offer_id||'').toLowerCase())).size;
 const perDay=days.length?c.gmv/days.length:null;
 const kpis=[
  ['₽','Оборот заказов',money(c.gmv),(perDay==null?'Нет закрытых дней':money(perDay)+' в день')+' · '+days.length+' закрытых дней',delta(pct(c.gmv,p.gmv))],
  ['▥','Заказано',fmt(c.units)+' шт',(c.orders==null?'Нет детализации заказов':fmt(c.orders)+' заказов'+(c.orders?' · '+(c.units/c.orders).toFixed(2).replace('.',',')+' шт в заказе':''))+(days.length?' · '+fmt(c.units/days.length)+' шт/день':''),delta(pct(c.units,p.units))+(c.orders!=null&&p.orders!=null?' <span class="muted">· заказы </span>'+delta(pct(c.orders,p.orders)):'')],
  ['◇','SKU с заказами',fmt(skus.length),stockedIdle?fmt(stockedIdle)+' SKU в наличии без заказов':'Все SKU в наличии продаются','<span class="muted">Без LIVE-дней</span>'],
  ['%','Реклама · ДРР',ads.drr!=null?ads.drr.toFixed(1).replace('.',',')+'%':'—',ads.spend||ads.days?'Расход '+money(ads.spend)+' · '+ads.sources.join(' + ')+(!ads.days?' · ДРР: нет полного покрытия':ads.days<ads.total?' · ДРР за '+ads.days+' из '+ads.total+' дн.':''):'Нет данных о расходах за период','<span class="muted">Расход к обороту заказов</span>']
 ];
 $('kpis').className='grid4';$('kpis').innerHTML=kpis.map(([icon,label,value,note,change])=>'<article class="card visual-kpi"><div class="kpi-label"><i>'+icon+'</i>'+label+'</div><strong>'+value+'</strong><small>'+note+'</small><div>'+change+'</div></article>').join('');
 const latest=live.at(-1),ts=payload.meta?.generated_at;
 $('dataAsOf').textContent=ts?'· данные на '+new Date(ts).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).replace(',',',')+' МСК':'';
 $('dailyContext').textContent='● Обновлено '+(ts?new Date(ts).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+' МСК':'—')+' · '+(days.length?date(days[0])+'–'+date(days.at(-1)):'Нет закрытых дней')+' · LIVE не входит в итог';
 $('liveContext').textContent=latest?'LIVE · '+date(latest.report_date)+' · '+money(latest.gmv):'LIVE-данных нет';
 const url=new URL(location.href);url.searchParams.set('tenant',tenant);url.searchParams.set('period',$('days').value);history.replaceState(null,'',url);
 const monthUrl=new URL('../monthly/',location.href);monthUrl.searchParams.set('tenant',tenant);if(data.filters.marketplace!=='ALL')monthUrl.searchParams.set('marketplace',data.filters.marketplace);$('monthlyLink').href=monthUrl;
 renderBreakdown(data);

 fillSkuLocalOptions(data);
 renderSkuTable(data);
 // Fill below the closed-day curve using its already calculated SVG points.
 $('trend').querySelectorAll('.daily-trend-fill').forEach(n=>n.remove());for(const line of $('trend').querySelectorAll('polyline:not([stroke-dasharray])')){const pts=line.getAttribute('points').split(' ');const first=pts[0].split(',')[0],last=pts.at(-1).split(',')[0];const polygon=document.createElementNS('http://www.w3.org/2000/svg','polygon');polygon.classList.add('daily-trend-fill');polygon.setAttribute('points',first+',226 '+pts.join(' ')+' '+last+',226');polygon.setAttribute('fill','#e6eddd');polygon.setAttribute('opacity','.6');line.before(polygon)}
}
$('rows').addEventListener('keydown',e=>{if(e.key==='Enter'){const row=e.target.closest('[data-key]');if(row){e.preventDefault();globalThis.openSku(row.dataset.key)}}});
