import {check, compare, csv, handoff, matchOrigin, ranking, source} from './model.mjs';
import {comparisonPath, series} from './series.mjs';

const $ = id => document.getElementById(id);
const el = (tag, label) => {
  const node = document.createElement(tag);
  if(label != null) node.textContent = label;
  return node;
};
const money = n => n == null ? 'No figure' : '$' + n.toLocaleString('en-CA');
const percent = share => share == null ? 'No figure' : share > 0 && share < .01 ? '<0.01%' : share.toFixed(2)+'%';
const difference = n => n == null ? 'No comparison' : n===0 ? 'Unchanged' :
  (n>0?'Up ':'Down ')+(Math.abs(n)<.01?'<0.01':Math.abs(n).toFixed(2))+' pp';
const fill = (select, items, key) => {
  select.replaceChildren(...items.map(([value,label])=>new Option(label,value)));
  select.value=key;
};
const params = new URLSearchParams(location.search);
let index, code, values, years, ids, serial=0, expanded=false;
const label = (id,y) => index.years[y]?.[id] ?? years.map(k=>index.years[k][id]).find(Boolean);
const name = (id,year) => id==='CA' ? 'Canadian re-imports' : label(id,year);
const notice = message => {
  $('answer').hidden=true;
  $('feedback').textContent=message;
};
const controls = ['origin','peer','from','to'];
let dollars = params.get('metric')==='cad';
const yearFile = (year, text) => {
  const anchor=el('a',text);
  anchor.href=source(year);
  return anchor;
};
function selection() {
  const {value:origin}=$('origin');
  if ($('peer').value===origin) $('peer').value='';
  for (const opt of $('peer').options) opt.disabled=Boolean(origin && origin===opt.value);
}
function find(term, exact){
  const tokens=term.trim().toLowerCase().replace(/^hs\s*(?=\d)/,'').replace(/(\d)[. -](?=\d)/g,'$1').split(/\s+/);
  const found=Object.entries(index.products).filter(([id,fields])=>{
    const text=[id,...fields].join(' ').toLowerCase();
    return tokens.every(token=>text.includes(token));
  }).sort(([a],[b])=>a.localeCompare(b));
  $('product-label').textContent='Product · '+found.length.toLocaleString('en-CA')+' codes';
  const entries=found.map(([id,[text]])=>[id,id+' · '+text]);
  const choice=exact ?? (found.length===1?found[0][0]:'');
  if(!Object.hasOwn(index.products, choice))entries.unshift(['',found.length?'Choose a matching product':'No matching products']);
  fill($('product'),entries,choice);
  if(!Object.hasOwn(index.products, choice))$('product').value='';
  $('product').disabled=!found.length;
}
async function load(id,request=new URLSearchParams()){
  const ticket=++serial;
  for(const key of controls){$(key).disabled=true;$(key).replaceChildren();}
  if(!Object.hasOwn(index.products,id)){
    notice(request.has('code')?'No matching product for this code in the published years. Try another six-digit code.':
      $('product').disabled?'No matching product. Try a shorter name or a six-digit code.':'Choose a product above to see its origins.');
    return;
  }
  notice('Checking import values…');
  try{
    const heading=id.slice(0,4);
    const response=await fetch('../data/origins/'+heading+'.json');
    if(!response.ok)throw Error();
    const bytes=await response.arrayBuffer();
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if(Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')!==index.files[heading])throw Error();
    if(ticket!==serial)return;
    values=check(JSON.parse(new TextDecoder().decode(bytes))[id],index.years);
    code=id;
    years=Object.keys(values).sort();
    ids=[...new Set(years.flatMap(y=>Object.keys(values[y][2])))];
    const to=request.get('year')??years.at(-1);
    const from=request.get('from')??years[0];
    const origin=request.has('origin')?matchOrigin(index.years,ids,request.get('origin')):
      years.includes(to)?ranking(values,from,to)[0].id:'';
    for(const key of controls)$(key).disabled=false;
    fill($('to'),years.map(y=>[y,y]),to);
    fill($('from'),years.map(y=>[y,y]),from);
    const choices = ids.sort((a,b)=>name(a,to).localeCompare(name(b,to))).map(k=>[k,name(k,to)]);
    fill($('origin'),choices,origin??'');
    const peer=request.get('peer') && matchOrigin(index.years,ids,request.get('peer'));
    fill($('peer'),[['','None'],...choices],peer??'');
    expanded=false;
    if(request.get('peer') && (!peer || peer===origin)) {
      selection();
      $('peer').selectedIndex=-1;
      notice('Choose a different second origin from the list, or select None.');
      return;
    }
    render();
  }catch{
    if(ticket===serial)notice('Could not verify the import figures. Reload to try again.');
  }
}

function yearChart(origin,peer,to,selected) {
  const {rows,ceiling,measure}=series(values,origin,peer,dollars);
  const format=dollars?money:percent;
  $('bars-title').textContent=dollars?'Value by year':'Share by year';
  $('cad-mode').setAttribute('aria-pressed',String(dollars));
  $('share-mode').setAttribute('aria-pressed',String(!dollars));
  $('legend').replaceChildren();
  for(const id of [origin,peer].filter(Boolean)){
    const key=el('span',name(id,to));
    if(id===peer) key.className='peer';
    $('legend').append(key);
  }
  const chart=$('bars');
  const annual=$('annual');
  chart.replaceChildren();
  annual.replaceChildren();
  for(const {year,observations} of rows){
    const first=observations[0];
    const row=el('button');
    row.type='button';
    row.className='trend';
    row.dataset.year=year;
    row.setAttribute('aria-pressed',String(year===to));
    row.append(el('b',year));
    const stacks=el('span');
    const ledger=el('article');
    const heading=el('div');
    heading.append(el('h3',year+' · HS '+code),yearFile(year,year+' ZIP ↗'));
    ledger.append(heading,el('p',first.name));
    const labels=[];
    for(const obs of observations){
      const line=el('span'),track=el('span'),bar=el('i');
      line.className='mark'+(obs.id===peer?' peer':'');
      const figure=obs[measure];
      if(figure==null) track.className='gap';
      else {
        bar.style.width=100*figure/ceiling+'%';
        track.append(bar);
      }
      line.append(track,el('strong',format(figure)));
      stacks.append(line);
      const place=name(obs.id,year);
      labels.push(place+' '+format(figure));
      const entry=el('div');
      entry.append(el('span',place),el('b',money(obs.amount)),el('strong',percent(obs.share)));
      ledger.append(entry);
    }
    const total=el('div');
    total.append(el('span','All origins'),el('b',money(first.total)),el('strong','100%'));
    ledger.append(total);
    annual.append(ledger);
    row.setAttribute('aria-label',year+' · '+labels.join(' · ')+(dollars?' CAD':' of import value'));
    row.append(stacks);
    row.onclick=()=>{
      $('to').value=year;
      if($('from').value>year) $('from').value=year;
      expanded=false;
      render();
      chart.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    };
    chart.append(row);
  }
  $('axis').textContent='Choose a year · Scale 0–'+format(ceiling)+(dollars?' CAD':' of all origins')+
    (rows.some(row=>row.observations[0].name!==selected.name)?' · Product wording varies by year.':'');
}

function render(){
  selection();
  const to=$('to').value, from=$('from').value, origin=$('origin').value, peer=$('peer').value;
  if(!to||!from)return notice('This year is unavailable for the selected product. Choose a year above.');
  if(!origin)return notice('That origin is unavailable for this product. Choose a listed origin above.');
  if(from>to)return notice('Choose a starting year no later than the trade year.');
  const country=name(origin,to), r=compare(values,from,to,origin);
  const path=comparisonPath(code,label(origin,to),to,from,peer,dollars);
  if(location.search!==path)history.replaceState(null,'',path+(location.hash==='#histories'?'#histories':''));
  $('permalink').href=path;
  $('copy-response').replaceChildren();
  $('selected').textContent='HS '+code+' · '+r.name;
  $('headline').textContent=country+' · '+(r.share==null?'No figure for '+to:percent(r.share)+' in '+to);
  $('math').textContent=r.share==null?'No recorded value for this origin. All origins combined came to '+money(r.total)+' CAD.':
    money(r.amount)+' of '+money(r.total)+' CAD spent on imports from all origins.';
  $('change').textContent=from===to?'Choose an earlier starting year to compare.':
    r.base.name!==r.name?'The product description changed. We leave the change blank.':
    r.change==null?'A value is missing for one of these years. No change calculated.':
    difference(r.change).replace(' pp',' percentage points')+' from '+percent(r.base.share)+' in '+from+'.';
  $('peer-report').hidden=$('swap-origin').hidden=!peer;
  if(peer) {
    const second=compare(values,from,to,peer);
    const place=name(peer,to);
    $('peer-headline').textContent=place+' · '+percent(second.share)+' in '+to;
    const gap=r.amount==null||second.amount==null?null:second.amount-r.amount;
    $('peer-summary').textContent=second.amount==null?'No recorded value for this origin in '+to+'.':
      money(second.amount)+' CAD'+(gap==null?'.':gap===0?' · Equal import values.':
        ' · '+money(Math.abs(gap))+(gap>0?' more than ':' less than ')+country+'.');
  }
  yearChart(origin,peer,to,r);
  $('year-source').href=source(to);
  $('year-source').textContent='Statistics Canada · '+to+' ZIP ↗';
  const report=years.filter(y=>y<=to&&values[y][3]).at(-1);
  const record=values[report]?.[3];
  const {duty}=handoff(code,to,origin,label(origin,to),null);
  $('duty').hidden=!duty||r.share==null;
  $('duty').textContent='Tariff items for '+country+' · '+to+' →';
  if(duty)$('duty').href=duty;
  $('companies').hidden=!report;
  $('revision').hidden=!report;
  document.querySelector('.links-out').hidden=!report&&$('duty').hidden;
  if(report){
    const {listing,matched}=handoff(code,report,origin,label(origin,report),record);
    $('companies').href=listing;
    $('companies').textContent='ISED '+report+' · '+(matched?country+' origin list':'national importer list')+' →';
    $('revision').textContent=(report!==to?'Company lists last available here for '+report+'. ':'')+
      (record.value && record.value!==values[report][1]?
      'For '+report+', ISED reports '+money(record.value)+' for this product. Statistics Canada reports '+money(values[report][1])+'. ':
      '')+'Company lists are separate from these shares. Coverage and revisions can differ.';
  }
  renderOthers(origin,peer,from,to,r.total);
  $('answer').hidden=false;
  $('feedback').textContent='';
}

function renderOthers(origin,peer,from,to,total) {
  const others=ranking(values,from,to).filter(t=>t.id!==origin);
  const visible=expanded?others:others.slice(0,6);
  $('other-heading').textContent='Other origins in '+to;
  $('context').textContent=others.length?'Choose an origin to make it the main series, or compare it with '+name(origin,to)+'.'+
    (from===to?'':' Change since '+from+' is in percentage points (pp).'):
    'No other origin recorded in this year.';
  const comparison=$('comparison');
  comparison.replaceChildren();
  for(const t of visible){
    const country=name(t.id,to);
    const row=el('div'),button=el('button');
    button.className='choose-origin';
    button.type='button';
    const place=el('strong',country);
    const share=el('span',percent(t.share));
    const bar=el('i');bar.style.width=t.share+'%';
    button.append(place,el('span',money(t.amount)),share,el('span',from===to?'':difference(t.change)),bar);
    button.onclick=()=>{
      $('origin').value=t.id;
      if(t.id===peer) $('peer').value=origin;
      showReport();
    };
    const add=el('button',t.id===peer?'Remove':'Compare');
    add.type='button';
    add.className='compare-origin';
    add.setAttribute('aria-pressed',String(t.id===peer));
    add.setAttribute('aria-label',t.id===peer?'Remove '+country+' from comparison':'Compare with '+country);
    add.onclick=()=>{
      $('peer').value=t.id===peer?'':t.id;
      showReport();
    };
    row.append(button,add);
    comparison.append(row);
  }
  $('more').hidden=others.length<=visible.length&&!expanded;
  $('more').textContent=expanded?'Show fewer':'Show all '+others.length+' other origins';
  const rest=others.slice(visible.length);
  $('residual').textContent=rest.length?'Remaining '+rest.length+' origins · '+percent(rest.reduce((sum,t)=>sum+t.amount,0)/total*100)+' of all imports of this product.':'';
}

function showReport(){
  expanded=false;
  render();
  $('headline').tabIndex=-1;
  $('headline').focus({preventScroll:true});
  $('yearly-view').scrollIntoView({block:'start'});
}
$('more').onclick=()=>{
  const before=$('comparison').childElementCount;
  expanded=!expanded;
  render();
  const row=$('comparison').children[expanded?before:0];
  row?.querySelector('button')?.focus();
};
$('swap-origin').onclick=()=>{
  const id=$('origin').value;
  $('origin').value=$('peer').value;
  $('peer').value=id;
  expanded=false;
  render();
};
$('share-mode').onclick=()=>{dollars=false;render();};
$('cad-mode').onclick=()=>{dollars=true;render();};
$('copy-view').onclick=async()=>{
  const url=$('permalink').href;
  const status=$('copy-response');
  try {
    await navigator.clipboard.writeText(url);
    if(url===$('permalink').href)status.textContent='Comparison link copied.';
  } catch {
    if(url!==$('permalink').href)return;
    const input=el('input');
    input.readOnly=true;
    input.value=url;
    input.setAttribute('aria-label','Comparison link');
    status.replaceChildren(input);
    input.select();
  }
};
$('download').onclick=()=>{
  const file=el('a');
  file.href=URL.createObjectURL(new Blob([csv(code,values,index.years,$('from').value)],{type:'text/csv;charset=utf-8'}));
  file.download='canada-'+code+'-by-origin.csv';
  file.click();
  setTimeout(()=>URL.revokeObjectURL(file.href),1000);
};
$('find').oninput=()=>{find($('find').value);load($('product').value);};
$('product').onchange=()=>load($('product').value);
for(const key of controls)$(key).onchange=()=>{expanded=false;render();};
try{
  $('feedback').textContent='Loading products…';
  index=await (await fetch('../data/origin-index.json')).json();
  const id=(params.get('code')??index.examples[0][0]).trim().replace(/^hs\s*(?=\d)/i,'').replace(/(\d)[. -](?=\d)/g,'$1');
  if(!params.has('code')&&!params.has('origin'))params.set('origin',index.examples[0][1]);
  find('',id);
  $('pickers').hidden=false;
  await load(id,params);
  if(location.hash==='#histories')$('histories').scrollIntoView({block:'start'});
}catch{notice('Import index unavailable. Reload to try again.');}
