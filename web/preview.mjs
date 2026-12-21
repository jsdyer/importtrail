import {check,ranking,source,matchOrigin} from './origin-share/model.mjs';

function node(tag,text,cls){
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function link(href,text,cls){
  const a=node('a',text,cls);a.href=href;return a;
}
const format=n=>n.toLocaleString('en-CA');
const pct=n=>(n>0&&n<.01?'<0.01':n.toFixed(2))+'%';

async function checkedJSON(url,expected){
  const response=await fetch(url,{referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('Missing file');
  const data=await response.arrayBuffer();
  const hash=await crypto.subtle.digest('SHA-256',data);
  const digest=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest!==expected)throw Error('Mixed editions');
  return JSON.parse(new TextDecoder().decode(data));
}

// The bar lengths use total import value as the denominator, even when
// only the leading origins are visible. Never apportion amounts to firms.
export function setupTrade(settings,home){
  let index,latestGroup;
  const dialog=document.getElementById('trade-preview');
  const spot=document.getElementById('spot-content');
  async function get(code){
    const heading=code.slice(0,4);
    if(!/^\d{6}$/.test(code))throw Error('Bad code');
    index??=await checkedJSON(new URL('data/origin-index.json',home),settings.index_digest);
    if(!latestGroup?.[code]){
      latestGroup=await checkedJSON(new URL('data/origins/'+heading+'.json',home),index.files[heading]);
    }
    return check(latestGroup[code],index.years);
  }
  function yearControl(code,available,year,change){
    const control=node('div',null,'year-switch');
    const choose=node('select');
    choose.setAttribute('aria-label','Preview trade year');
    for(const y of available.sort().reverse())choose.add(new Option(y,y));
    choose.value=year;
    choose.onchange=()=>change(choose.value);
    control.append(node('span','HS '+code,'code'),choose);
    return control;
  }
  function draw(box,code,label,years,year,selected){
    const [description,total,amounts,record]=years[year];
    const ranked=ranking(years,year,year);
    const wanted=selected?matchOrigin(index.years,Object.keys(amounts),selected):null;
    const name=id=>id==='CA'?'Canadian re-imports':index.years[year][id];
    const path=id=>new URL('origin-share/?'+new URLSearchParams({code,year,origin:id}),home);
    const data=node('div',null,'breakdown'),cargo=node('div',null,'cargo'),right=node('div',null,'leaders');
    if(box===spot)box.dataset.year=year;
    const control=yearControl(code,Object.keys(years),year,next=>{
      draw(box,code,label,years,next,selected);
      box.querySelector('select').focus({preventScroll:true});
    });
    const intro=node('p','Canada imported ');
    intro.append(node('strong','CAD $'+format(total)),' from '+format(ranked.length)+' recorded '+(ranked.length===1?'origin':'origins')+'.');
    const links=node('div',null,'cargo-links');
    cargo.append(control,node('h3',label),intro);
    if(selected){
      const row=ranked.find(r=>r.id===wanted);
      cargo.append(node('p',row?name(wanted)+' · $'+format(row.amount)+' ('+pct(row.share)+')':
        'No matching value for '+selected+' in '+year+'.','selected-port'));
    }
    if(record){
      const params=new URLSearchParams({year});
      const country=wanted?record.origins[wanted]:null;
      if(country)params.set('origin',country);
      links.append(link(new URL(record.path+'?'+params+(country?'#origins':''),home),
        country?'Importers from '+name(wanted)+' →':'Open importer report →'));
    }else links.append(node('span','No company list for '+year+'.'));
    links.append(link(path(wanted||ranked[0].id),'Compare origin shares →'));
    cargo.append(links);
    right.append(node('h3','Leading origins by value · '+year));
    for(const row of ranked.slice(0,settings.top_origins)){
      const a=link(path(row.id),null,'origin-stat');
      const track=node('span',null,'track'),bar=node('i');
      track.setAttribute('aria-hidden','true');
      bar.style.width=row.share+'%';track.append(bar);
      a.append(node('span',name(row.id)),track,node('span','$'+format(row.amount)),node('b',pct(row.share)));
      right.append(a);
    }
    const note=node('p','Share of this product’s total import value. Select an origin for yearly figures. ');
    note.append(link(source(year),'Statistics Canada · ZIP'));
    right.append(note);
    data.append(cargo,right);
    const scope=node('details',null,'classification');
    scope.append(node('summary','Product definition and sources'),node('p',description),
      node('p','Statistics Canada · HS '+code+' · '+year+' · ODPFN015. All twelve months, in Canadian dollars. Files checked '+settings.value_check+'. ISED publishes separate importer lists. These values cannot be attributed to individual companies.'));
    box.replaceChildren(data,scope);
  }
  async function display(box,code,name,year,country=''){
    const current=box.dataset.id=String(1+Number(box.dataset.id||0));
    box.setAttribute('aria-busy','true');
    box.replaceChildren(node('p','Checking the trade values…','pending'));
    try{
      const years=await get(code);
      if(box.dataset.id!==current)return;
      if(box===spot && !years[year])year=Object.keys(years).sort().at(-1);
      if(!years[year])throw Error('No data for this year');
      draw(box,code,name,years,year,country);
    }catch{
      if(box.dataset.id!==current)return;
      const note=node('p','This preview could not be verified. ','pending');
      note.append(link(new URL('origin-share/?'+new URLSearchParams({code,year}),home),'Open the origin report →'));
      box.replaceChildren(note);
    }finally{if(box.dataset.id===current)box.removeAttribute('aria-busy');}
  }
  if(spot){
    const group=document.querySelector('.sample-list');
    // Keep the first example in the HTML. No fetch until the visitor switches years or products.
    const {hs,years,year}=spot.dataset;
    const label=spot.querySelector('.cargo h3').textContent;
    if(years)spot.querySelector('.cargo .code').replaceWith(yearControl(hs,years.split(','),year,async next=>{
      await display(spot,hs,label,next);
      if(document.activeElement===document.body)spot.querySelector('select')?.focus({preventScroll:true});
    }));
    for(const button of group.children)button.onclick=()=>{
      for(const option of group.children)option.setAttribute('aria-pressed',String(button===option));
      display(spot,button.dataset.sample,button.textContent,spot.dataset.year);
    };
    group.hidden=false;
  }
  return (card,country)=>{
    dialog.showModal();
    dialog.scrollTop=0;
    display(document.getElementById('quick-trade'),card.code,card.name,card.year,country);
  };
}
