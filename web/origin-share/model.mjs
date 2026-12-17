export const pct = (amount,total) => Number.isSafeInteger(amount) && amount >= 0 &&
  Number.isSafeInteger(total) && total > 0 && amount <= total ? amount/total*100 : null;

export function check(values, years) {
  for(const [year,row] of Object.entries(values)){
    if(!Object.hasOwn(years,year)||!Array.isArray(row))throw Error('Unknown year');
    const [label,total,origins] = row;
    if(!label || !Number.isSafeInteger(total)||total<=0 ||
      Object.keys(origins).some(key=>!Object.hasOwn(years[year],key)||pct(origins[key],total)==null) ||
      Object.values(origins).reduce((a,b)=>a+b,0)!==total)throw Error('Incorrect denominator');
  }
  return values;
}

export function point(values,year,origin) {
  const [name,total,amounts] = values[year]??[];
  const amount=amounts?.[origin];
  return {year,name,total,amount,share:pct(amount,total)};
}

export function compare(values,from,to,origin) {
  const base=point(values,from,origin), selected=point(values,to,origin);
  const change=base.name===selected.name && base.share!=null && selected.share!=null ?
    selected.share-base.share : null;
  return {...selected,change,base};
}

export function ranking(values,from,to){
  return Object.keys(values[to][2]).map(id=>({id,...compare(values,from,to,id)}))
    .sort((a,b)=>b.amount-a.amount||a.id.localeCompare(b.id));
}

export function matchOrigin(years, names, q){
  const term=q.trim().toLocaleLowerCase("en-CA");
  const aliases={'united states':'US','canadian re-imports':'CA','re-imports (canada)':'CA','vietnam':'VN'};
  if(Object.hasOwn(aliases,term)&&names.includes(aliases[term]))return aliases[term];
  return names.find(id=>id.toLowerCase()===term ||
    Object.values(years).some(y=>y[id]?.toLocaleLowerCase("en-CA")===term));
}

export function handoff(code,year,id,country,record){
  const params=new URLSearchParams({code,origin:country,year,classification:"HS2022"});
  const duty=code.slice(0,2)>"97" || ["ZX","ZZ"].includes(id) ? null : "https://coolcode.ca/dutycheck/?"+params;
  let listing=null,matched=false;
  if(record){
    const q=new URLSearchParams({year});
    const label=record.origins[id];
    if(label){ q.set("origin",label); matched=true; }
    listing="../"+record.path+"?"+q+(matched?"#origins":"#national");
  }
  return {duty,listing,matched};
}

export function csv(code,values,years,reference){
  const rows=[["Year","Classification","HS6","Product","Origin code","Origin","Value CAD","All origins CAD","Share percent","Base year","Change in percentage points","Source"]];
  const keys=[...new Set(Object.values(values).flatMap(v=>Object.keys(v[2])))].sort();
  for(const year of Object.keys(values).sort()){
    for(const id of keys){
      const r=compare(values,reference,year,id);
      rows.push([year,"HS2022",code,r.name,id,years[year][id],r.amount,r.total,r.share,reference,r.change,source(year)]);
    }
  }
  const cell=x=>{
    let s=String(x??"");
    if(typeof x==="string" && /^[\s]*[=+@-]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  return rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}

export const source=year=>'https://www150.statcan.gc.ca/n1/pub/71-607-x/2021004/zip/CIMT-CICM_Imp_'+year+'.zip';
