import {prepareCards,prepareValues,search} from './model.mjs';
import {createNameSearch} from './names.mjs';
import {resultURL,filterResults,resultCSV} from './catalog-model.mjs';
import {setupTrade} from './preview.mjs';

const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  node.textContent=text;
  return node;
};
const form=$('catalog-filter'),{q,year,origin,sector}=form.elements;
const home=new URL(form.dataset.root,location.href),latest=year.value;
const settings=JSON.parse($('port-settings').textContent);
const openTrade=setupTrade(settings,home);
const params=new URL(location.href).searchParams;
const names=createNameSearch();
const list=$('matches'),status=$('search-status'),more=$('more');
const tools=document.querySelector('.result-tools');
const suggestions=$('suggestions'),reset=$('reset-search'),types=$('result-types');
const number=n=>n.toLocaleString('en-CA');
const requested=params.get('year');
if(requested){
  if(![...year.options].some(o=>o.value===requested))year.add(new Option(requested+' (unavailable)',requested));
  year.value=requested;
}
q.value=params.get('q')||'';
if([...sector.options].some(o=>o.value===params.get('sector')))sector.value=params.get('sector');
let selectedOrigin=params.get('origin')||'';
let type=['lists','values'].includes(params.get('show'))?params.get('show'):'';
let browsing=!!(type||params.get('show')==='all')&&!q.value&&!sector.value&&!selectedOrigin&&year.value===latest;
let token=0, pending=0, timer, loaded=false, valueError=false, jump=false;
let cards=[],values=[],matches=[],visible=[],shown=0;
const currentCountry=()=>origin.disabled?selectedOrigin:origin.value;
const hasFilters=()=>!!(browsing||q.value.trim()||sector.value||currentCountry()||year.value!==latest);

async function load(file,edition){
  const name=new URL('data/'+file+'-'+edition+'.json',home);
  if('DecompressionStream' in window){
    try{
      const packed=await fetch(name.href+'.gz');
      if(packed.ok)return await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).json();
    }catch{/* Some servers decompress gzip on delivery. */}
  }
  const response=await fetch(name);
  if(!response.ok)throw Error('Index unavailable');
  return response.json();
}

function address(){
  const url=new URL(location.pathname,location.origin);
  for(const [key,value] of [['q',q.value.trim()],['year',hasFilters()?year.value:''],['sector',sector.value],['origin',currentCountry()],['show',type||(browsing?'all':'')]]){
    if(value)url.searchParams.set(key,value);
  }
  return url;
}
function updateURL(){
  history.replaceState(null,'',address());
  $('copy-status').replaceChildren();
}

function showMore(){
  const batch=visible.slice(shown,shown+settings.page_size);
  const fragment=document.createDocumentFragment();
  for(const row of batch){
    const {card,reason,origin:isOrigin}=row;
    const box=el('article','','result-card');
    const a=el('a','','product');
    a.dataset.code=card.code;
    a.href=resultURL(row,origin.value,home);
    a.append(el('span','HS '+card.code+' · '+card.year,'code'),el('b',card.name));
    const country=origin.value||(isOrigin?reason:'');
    if(card.valueOnly){
      box.classList.add('values-only');
      a.classList.add('values-only');
      a.append(el('span',(country?country+' · ':'')+'Import values only →','origin-count'),
        el('span','Statistics Canada · No matching company list in this search.','meta'));
    }else{
      if(country){
        const n=card.countries[country];
        a.append(el('span',country+' · '+number(n)+(n===1?' listed entry':' listed entries'),'origin-count'));
      }else{
        const n=card.national;
        a.append(el('span',(n?number(n)+(n===1?' national entry':' national entries'):'No national list')+
          ' · '+card.origins+(card.origins===1?' origin':' origins'),'meta'));
      }
      if(reason&&!isOrigin)a.append(el('span','Listed entry · '+reason,'reason'));
    }
    box.append(a);
    const bottom=el('div','','card-foot');
    bottom.append(el('span',card.valueOnly?'Trade values':'Importer lists'));
    if(valueCodes.has(card.code)){
      const preview=el('button','Trade preview ↗');
      preview.type='button';
      preview.setAttribute('aria-haspopup','dialog');
      preview.setAttribute('aria-label','Trade preview for '+card.name);
      preview.onclick=()=>openTrade(card,country);
      bottom.append(preview);
    }
    box.append(bottom);
    fragment.append(box);
  }
  list.append(fragment);
  shown+=batch.length;
  more.hidden=shown>=visible.length;
  more.textContent='Show more products ('+number(shown)+' of '+number(visible.length)+')';
}

function surroundings(){
  const active=hasFilters();
  for(const id of ['featured','directory','highlights','browse','aisle-jump'])if($(id))$(id).hidden=active;
  reset.hidden=!active;
  suggestions.hidden=!!(q.value.trim()||currentCountry());
  for(const button of suggestions.querySelectorAll('[data-needs-list="1"]'))button.hidden=year.selectedOptions[0]?.dataset.lists!=='1';
}
function clear(){
  list.replaceChildren();shown=0;visible=[];more.hidden=true;
  tools.hidden=$('show-results').hidden=$('edit-filters').hidden=true;
}
function focusResult(){
  const first=list.querySelector('a');
  if(first){first.focus({preventScroll:true});status.scrollIntoView({block:'start'});}
  else{status.tabIndex=-1;status.focus();}
}
function paint(loading=false,failed=false){
  clear();
  const n=matches.length,v=matches.filter(r=>r.card.valueOnly).length;
  visible=filterResults(matches,type);
  status.textContent=n?number(visible.length)+(visible.length===1?' matching product':' matching products')+
    ' · '+year.value+(origin.value?' · '+origin.value:''):
    loading?'Checking listings…':'No matches here. Try another year, origin or shorter search.';
  if(!cards.length)status.textContent+=' Statistics Canada values only. No importer directory for this year.';
  else if(n&&v&&!type)status.textContent+=' Includes '+number(v)+' with import values only.';
  if(valueError){
    if(!n&&!loading)status.textContent='No matching importer list.';
    status.textContent+=' The value search could not load. Reload to retry.';
  }
  if(loading&&n)status.textContent+=' Checking company and origin lists…';
  if(failed)status.textContent+=' Company, city and origin search could not load. Reload to retry.';
  types.replaceChildren();
  for(const [code,label,total] of [['','All',n],['lists','Importer lists',n-v],['values','Values only',v]]){
    const button=el('button',label+' ('+number(total)+')');
    button.type='button';
    button.dataset.kind=code;
    button.setAttribute('aria-pressed',String(type===code));
    button.disabled=!total && code!==type;
    button.onclick=()=>{
      type=code;updateURL();paint(loading,failed);
      types.querySelector('[data-kind="'+code+'"]').focus({preventScroll:true});
    };
    types.append(button);
  }
  tools.hidden=!n;
  types.hidden=!type && (!v||v===n) && !loading;
  $('export-search').disabled=loading||!visible.length;
  showMore();
  $('show-results').hidden=$('edit-filters').hidden=!visible.length;
  if(!loading&&jump){jump=false;focusResult();}
}

function render(){
  const id=++pending;
  clearTimeout(timer);
  surroundings();
  if(!loaded)return;
  const term=q.value.trim(), country=origin.value;
  if(!hasFilters()){clear();status.textContent=valueError?'The value search could not load. Reload to retry.':'';return;}
  const scan=cards.length&&term&&!/^(?:hs\s*)?\d{4}[. -]?\d{2}$/i.test(term);
  matches=search(cards,[],term,sector.value,country,values);
  paint(!!scan);
  if(!scan)return;
  timer=setTimeout(async()=>{
    try{
      const rows=await names.lookup(year.value,term,country);
      if(id!==pending)return;
      matches=search(cards,rows,term,sector.value,country,values);
      // Preserve keyboard position while the background lookup completes.
      const active=document.activeElement.closest('#matches a,#matches button,#result-types button');
      const at=active?.closest('article')?.querySelector('a')?.dataset.code;
      const limit=shown;
      paint();
      if(active){
        while(shown<Math.min(visible.length,limit))showMore();
        const dest=at?list.querySelector('a[data-code="'+at+'"]'):null;
        (dest?(active.tagName==='BUTTON'?dest.nextElementSibling.querySelector('button'):dest):
          types.querySelector('[aria-pressed="true"]'))?.focus({preventScroll:true});
      }
    }catch{if(id===pending)paint(false,true);}
  },150);
}

let valueCodes=new Set();
async function edition(country){
  const run=++token;
  ++pending;clearTimeout(timer);names.close();
  loaded=false;selectedOrigin=country;origin.disabled=true;
  clear();surroundings();
  const tradeYear=year.value, opt=year.selectedOptions[0]?.dataset;
  const listed=opt?.lists==='1',expected=Number(opt?.values);
  $('year-info').hidden=listed||!expected;
  $('year-info').textContent=tradeYear+' has import values only. Choose '+latest+' for the latest company and city lists.';
  q.placeholder=listed?'Product, HS code, company or city':'Product or six-digit HS code';
  status.textContent='Opening '+tradeYear+' records…';
  try{
    if(!/^\d{4}$/.test(tradeYear)||!opt?.lists)throw Error();
    const [data,extra]=await Promise.all([listed?load('catalog',tradeYear):[],
      expected?load('value-search',tradeYear).then(d=>prepareValues(d,tradeYear,expected)).catch(()=>null):[]]);
    if(run!==token)return;
    cards=prepareCards(data);values=extra??[];valueError=extra===null;
    valueCodes=new Set(values.map(c=>c.code));
    if((listed&&!cards.length)||(!listed&&!values.length)||cards.some(c=>c.year!==tradeYear))throw Error();
    const places=[...new Set([...cards,...values].flatMap(c=>Object.keys(c.countries)))].sort((a,b)=>a.localeCompare(b));
    origin.replaceChildren(new Option('All origins',''),...places.map(place=>new Option(place,place)));
    if(selectedOrigin&&!places.includes(selectedOrigin))origin.add(new Option(selectedOrigin+' (unavailable)',selectedOrigin));
    origin.value=selectedOrigin;
    origin.disabled=false;
    loaded=true;
    render();
  }catch{
    if(run===token){
      clear();reset.hidden=false;suggestions.hidden=true;
      status.textContent='That edition is unavailable. Choose another year or clear filters.';
      jump=false;
    }
  }
}

function filter(){
  browsing=false;type='';jump=false;updateURL();render();
}
q.oninput=sector.onchange=origin.onchange=filter;
year.onchange=()=>{
  browsing=false;jump=false;type='';updateURL();edition(currentCountry());
};
form.onsubmit=event=>{
  event.preventDefault();
  if(!hasFilters())browsing=true;
  jump=true;updateURL();render();
};
reset.onclick=()=>{
  browsing=false;
  q.value=sector.value=selectedOrigin=origin.value=type='';
  jump=false;
  const reload=year.value!==latest||!loaded;
  year.value=latest;updateURL();
  if(reload)edition('');else render();
  q.focus();
};
for(const button of suggestions.querySelectorAll('button'))button.onclick=()=>{
  q.value=button.dataset.product;
  sector.value='';
  selectedOrigin=button.dataset.source;
  if(!origin.disabled){
    if(selectedOrigin&&![...origin.options].some(o=>o.value===selectedOrigin))origin.add(new Option(selectedOrigin+' (unavailable)',selectedOrigin));
    origin.value=selectedOrigin;
  }
  filter();
  q.focus({preventScroll:true});
  form.scrollIntoView({block:'nearest'});
};
$('copy-search').onclick=async()=>{
  const url=address().href,box=$('copy-status');
  try{
    await navigator.clipboard.writeText(url);
    if(address().href===url)box.textContent='Copied with your search and filters.';
  }catch{
    if(address().href!==url)return;
    const field=el('input','');
    field.setAttribute('aria-label','Search link');
    field.value=url;field.readOnly=true;box.replaceChildren(field);field.select();
  }
};
$('export-search').onclick=()=>{
  const blob=new Blob(['\uFEFF',resultCSV(visible,origin.value,home)],{type:'text/csv;charset=utf-8'});
  const a=el('a','');
  a.download='canadian-imports-'+year.value+'.csv';
  a.href=URL.createObjectURL(blob);
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
more.onclick=()=>{
  const first=shown;showMore();
  list.children[first]?.querySelector('a')?.focus();
};
$('show-results').onclick=focusResult;
$('edit-filters').onclick=()=>q.focus();
form.hidden=false;
if(!hasFilters())type='';
edition(selectedOrigin);
