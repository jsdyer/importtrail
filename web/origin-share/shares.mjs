import {check, compare, csv, handoff, matchOrigin, point, ranking, source} from './model.mjs';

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
const controls = ['origin','from','to'];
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
    fill($('origin'),ids.sort((a,b)=>name(a,to).localeCompare(name(b,to))).map(k=>[k,name(k,to)]),origin??'');
    expanded=false;
    render();
  }catch{
    if(ticket===serial)notice('Could not verify the import figures. Reload to try again.');
  }
}

function render(){
  const to=$('to').value, from=$('from').value, origin=$('origin').value;
  if(!to||!from)return notice('This year is unavailable for the selected product. Choose a year above.');
  if(!origin)return notice('That origin is unavailable for this product. Choose a listed origin above.');
  if(from>to)return notice('Choose a starting year no later than the trade year.');
  const country=name(origin,to), r=compare(values,from,to,origin);
  const query=new URLSearchParams({code,origin:label(origin,to),year:to,from});
  history.replaceState(null,'','?'+query);
  $('permalink').href='?'+query;
  $('selected').textContent='HS '+code+' · '+r.name;
  $('headline').textContent=country+' · '+(r.share==null?'No figure for '+to:percent(r.share)+' in '+to);
  $('math').textContent=r.share==null?'No recorded value for this origin. All origins combined came to '+money(r.total)+' CAD.':
    money(r.amount)+' of '+money(r.total)+' CAD spent on imports from all origins.';
  $('change').textContent=from===to?'Choose an earlier starting year to compare.':
    r.base.name!==r.name?'The product description changed. We leave the change blank.':
    r.change==null?'A value is missing for one of these years. No change calculated.':
    difference(r.change).replace(' pp',' percentage points')+' from '+percent(r.base.share)+' in '+from+'.';
  $('bars-title').textContent=country+' · share of import value';
  $('bars').replaceChildren();
  const trend=years.map(y=>point(values,y,origin));
  const scale=Math.max(1,Math.ceil(Math.max(...trend.map(t=>t.share))/5)*5);
  for(const t of trend){
    const row=el('div');row.className='trend'+(t.year===to?' active':'');
    const track=el('span'),bar=el('i');
    if(t.share!=null){bar.style.width=t.share/scale*100+'%';track.append(bar);}
    else track.className='gap';
    row.append(el('span',t.year),track,el('strong',percent(t.share)));
    $('bars').append(row);
  }
  $('axis').textContent='Scale 0–'+scale+'% · '+(trend.some(t=>r.name!==t.name)?
    'Product descriptions vary. See yearly figures below.':'Canadian dollars, customs basis');
  const report=years.filter(y=>y<=to&&values[y][3]).at(-1);
  const record=values[report]?.[3];
  const {duty}=handoff(code,to,origin,label(origin,to),null);
  $('duty').hidden=!duty||r.share==null;
  if(duty)$('duty').href=duty;
  $('companies').hidden=!report;
  $('revision').hidden=!report;
  if(report){
    const {listing,matched}=handoff(code,report,origin,label(origin,report),record);
    $('companies').href=listing;
    $('companies').textContent='ISED '+report+' · '+(matched?country+' origin list':'national importer list')+' →';
    $('revision').textContent=(report!==to?'Company lists last available here for '+report+'. ':'')+
      (record.value && record.value!==values[report][1]?
      'For '+report+', ISED reports '+money(record.value)+' for this product. Statistics Canada reports '+money(values[report][1])+'. ':
      '')+'Company lists are separate from these shares. Coverage and revisions can differ.';
  }
  const others=ranking(values,from,to).filter(t=>t.id!==origin);
  const visible=expanded?others:others.slice(0,6);
  $('other-heading').textContent='Other origins in '+to;
  $('context').textContent=others.length?'Select an origin to compare it. Change since '+from+' is in percentage points (pp).':
    'No other origin recorded in this year.';
  $('comparison').replaceChildren();
  for(const t of visible){
    const button=el('button');
    button.type='button';
    const place=el('strong',name(t.id,to));
    const share=el('span',percent(t.share));
    const bar=el('i');bar.style.width=t.share+'%';
    button.append(place,el('span',money(t.amount)),share,el('span',from===to?'':difference(t.change)),bar);
    button.onclick=()=>{
      $('origin').value=t.id;
      render();
      $('origin').focus();
    };
    $('comparison').append(button);
  }
  $('more').hidden=others.length<=6;
  $('more').textContent=expanded?'Show fewer':'Show all '+others.length+' other origins';
  const rest=others.slice(visible.length);
  $('residual').textContent=rest.length?'Remaining '+rest.length+' origins · '+percent(rest.reduce((sum,t)=>sum+t.amount,0)/r.total*100)+' of all imports of this product.':'';
  $('annual').replaceChildren();
  for(const t of trend){
    const p=el('p'),a=el('a',t.year+' source ZIP');
    a.href=source(t.year);
    p.append(a,document.createTextNode(' · '+t.name+' · '+name(origin,t.year)+' '+money(t.amount)+' / '+money(t.total)+' CAD · '+percent(t.share)));
    $('annual').append(p);
  }
  $('answer').hidden=false;
  $('feedback').textContent='';
}
$('more').onclick=()=>{expanded=!expanded;render();};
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
  index=await (await fetch('../data/origin-index.json')).json();
  const id=(params.get('code')??index.examples[0][0]).trim().replace(/^hs\s*(?=\d)/i,'').replace(/(\d)[. -](?=\d)/g,'$1');
  if(!params.has('code')&&!params.has('origin'))params.set('origin',index.examples[0][1]);
  find('',id);
  $('pickers').hidden=false;
  await load(id,params);
}catch{notice('Import index unavailable. Reload to try again.');}
