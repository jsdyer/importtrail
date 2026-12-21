// Keep duplicates. Each occurrence can match at most one row from the other workbook.
export function compareLists(older,newer,origin=""){
  const rows = record => (origin ? Object.hasOwn(record.origins,origin) && record.origins[origin] : record.national) || [];
  const before=rows(older),after=rows(newer);
  const sourceLabel=r=>r.description_source && r.description_source!=="ISED" ? null : r.description;
  const labels=[sourceLabel(older),sourceLabel(newer)];
  const wording=labels.some(x=>!x)?"missing":labels[0]===labels[1]?"same":"different";
  const result={labels,wording,counts:[before.length,after.length],groups:null};
  if(!before.length||!after.length)return result;
  const groups={both:[],later:[],earlier:[]};
  const keys=new Map();
  for(const i of before){
    const row=older.firms[i],key=JSON.stringify(row);
    if(!keys.has(key))keys.set(key,{row,left:0});
    keys.get(key).left++;
  }
  for(const i of after){
    const row=newer.firms[i],previous=keys.get(JSON.stringify(row));
    if(previous?.left){previous.left--;groups.both.push(row);}
    else groups.later.push(row);
  }
  for(const {row,left} of keys.values())for(let n=0;n<left;n++)groups.earlier.push(row);
  return {...result,groups};
}

export function comparisonCSV(result,years,origin,code){
  if(!result.groups)throw Error("Two published lists are required");
  const quote=value=>{
    let s=String(value);
    if(/^[\s]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  const header=["Product","List","Name","City","Province or region",...years.map(y=>"Listed "+y),...years.map(y=>"ISED description "+y)];
  const lines=[header];
  for(const [group,rows] of Object.entries(result.groups))for(const row of rows){
    lines.push(["HS "+code,origin||"National",...row,group==="later"?"No":"Yes",group==="earlier"?"No":"Yes",...result.labels.map(x=>x||"Not supplied")]);
  }
  return lines.map(fields=>fields.map(quote).join(",")).join("\r\n")+"\r\n";
}

// Optional review only. Keep the original counts and reject ambiguous counterparts.
export function possibleVariants({earlier,later}){
  const index=rows=>{
    const out=new Map();
    for(const row of rows){
      if(!row[1]||!row[2])continue;
      const name=row[0].normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
      if(name.length<5)continue;
      const key=JSON.stringify([name,...row.slice(1)]);
      out.set(key,out.has(key)?null:row);
    }
    return out;
  };
  const next=index(later),matches=new Map();
  for(const [key,row] of index(earlier)){
    const other=next.get(key);
    if(other&&row&&other[0]!==row[0]){matches.set(row,other);matches.set(other,row);}
  }
  return matches;
}

// Both years share a single count scale. Lengths refer to entries in the
// selected ISED lists, with the exact matches counted in each year's bar.
export function listBars({counts,groups}){
  if(!groups)return [];
  const max=Math.max(...counts);
  return ["earlier","later"].map((only,i)=>({
    total:counts[i],
    parts:["both",only].map(group=>({
      group,count:groups[group].length,width:100*groups[group].length/max
    })).filter(part=>part.count)
  }));
}

// Build a fresh link, omitting any report filters, free text or row fragment.
export function comparisonLink(productURL,years,origin,group){
  const url=new URL(productURL);
  url.search="";
  url.searchParams.set("from",years[0]);
  url.searchParams.set("to",years[1]);
  if(origin)url.searchParams.set("origin",origin);
  if(group)url.searchParams.set("group",group);
  url.hash="compare";
  return url.href;
}
