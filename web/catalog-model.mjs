export function resultURL(row, country, base) {
  const {card, reason, origin}=row;
  const url=new URL(card.valueOnly?'origin-share/':'records/hs-'+card.code+'/',base);
  if(card.valueOnly)url.searchParams.set('code',card.code);
  url.searchParams.set('year',card.year);
  if(card.valueOnly){
    if(country && Object.hasOwn(card.countries,country))url.searchParams.set('origin',card.countries[country]);
  }else{
    const list=country || (origin?reason:'');
    if(list){url.searchParams.set('origin',list);url.hash='origins';}
    if(reason&&!origin){url.searchParams.set('firm',reason);url.hash='matching-firm';}
  }
  return url.href;
}

export function filterResults(rows,type) {
  if(type==='values')return rows.filter(row=>row.card.valueOnly);
  if(type==='lists')return rows.filter(row=>!row.card.valueOnly);
  return rows;
}

export function resultCSV(rows,country,base){
  const data=[['HS6','Trade year','Product','Sector','Match type','Origin filter or matched list','Published entry matched','National entries','Entries from selected origin','Published origin lists','Report']];
  for(const row of rows){
    const {card,reason,origin}=row, place=country||(origin?reason:'');
    data.push([card.code,card.year,card.name,card.sector,card.valueOnly?'Statistics Canada values only':'ISED importer report',
      place,!origin?reason:'',card.national,!card.valueOnly&&place?card.countries[place]:'',card.origins,resultURL(row,country,base)]);
  }
  const cell=value=>{
    let s=String(value??'');
    if(/^\s*[+=@-]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  return data.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
