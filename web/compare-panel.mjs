import {matches} from "./model.mjs";
import {compareLists,comparisonCSV,possibleVariants,listBars,comparisonLink} from "./compare.mjs?v=2";

function node(tag,content,style){
  const n=document.createElement(tag);
  if(content!==undefined)n.textContent=content;
  if(style)n.className=style;
  if(tag==="button")n.type="button";
  return n;
}
function field(name,options){
  const label=node("label",name),select=node("select");
  select.id="compare-"+options;
  label.append(select);
  return [label,select];
}
function choices(select,items,value){
  select.replaceChildren(...items.map(([key,label])=>new Option(label,key)));
  if(items.some(([key])=>key===value))select.value=value;
}
const fmt=n=>n.toLocaleString("en-CA");
const entries=n=>fmt(n)+(n===1?" entry":" entries");

export async function mount(panel,body){
  const {code,year,root}=panel.dataset;
  const size=Number(panel.dataset.pageSize);
  const batch=Number.isSafeInteger(size)&&size>0?size:25;
  const response=await fetch(root+"data/products/"+code+".json");
  if(!response.ok)throw Error("Data unavailable");
  const {years}=await response.json();
  const all=Object.keys(years).sort();
  if(all.length<2||!all.includes(year))throw Error("Edition unavailable");
  const query=new URLSearchParams(location.search);
  const productURL=new URL(root+"records/hs-"+code+"/",location.href);
  const title=node("h3",panel.dataset.product+" · HS "+code);
  const controls=node("div",undefined,"comparison-controls");
  const [fromLabel,from]=field("Earlier year","from"),[toLabel,to]=field("Later year","to"),[scopeLabel,scope]=field("Importer list","origin");
  controls.append(fromLabel,toLabel,scopeLabel);
  const warning=node("p",undefined,"comparison-warning");
  const wording=node("details",undefined,"comparison-sources"),labels=node("div");
  wording.append(node("summary","Product descriptions and ISED workbooks"),labels);
  const answer=node("p",undefined,"comparison-answer");
  answer.id="comparison-answer";
  answer.setAttribute("role","status");
  const results=node("div"),groups=node("div",undefined,"comparison-groups");
  groups.setAttribute("role","group");
  groups.setAttribute("aria-label","Choose which entries to inspect");
  const chart=node("div",undefined,"comparison-chart");
  const explanation=node("p","Entries match on exact name, city and region. A move, spelling change or ISED’s criteria can change a listing even if imports continue.","meta");
  const search=node("input");
  search.type="search";search.placeholder="Name, city or region";search.id="comparison-find";
  search.autocomplete="off";search.spellcheck=false;
  const searchLabel=node("label","Find an entry across groups");
  searchLabel.append(search);
  const clear=node("button","Clear group search");
  const shown=node("p",undefined,"meta");shown.setAttribute("role","status");
  const rows=node("ul",undefined,"comparison-rows");
  rows.id="comparison-rows";
  const more=node("button","Show more entries","comparison-more");
  const download=node("button","Download all groups (CSV)");
  const share=node("a","Link to this comparison");
  const copy=node("button","Copy comparison link");
  copy.id="copy-comparison";
  const copied=node("span");
  copied.setAttribute("role","status");
  const sharing=node("div",undefined,"comparison-copy");
  sharing.append(copy,copied);
  const links=node("div",undefined,"links");
  links.append(share,download);
  const find=node("div",undefined,"comparison-find");
  find.append(searchLabel,clear,shown);
  const emptyHelp=node("button",undefined,"comparison-suggest");
  const heading=node("div",undefined,"comparison-heading");
  heading.append(title,sharing);
  results.append(chart,groups,explanation);
  body.replaceChildren(heading,controls,answer,emptyHelp,results,warning,wording,find,rows,more,links);
  let result,selected,group,filtered=[],n=0,similar,receipts={};

  function setLater(y){
    choices(to,all.filter(k=>k>from.value).map(k=>[k,k]),y);
  }
  function report(edition){
    const url=new URL(productURL);
    url.searchParams.set("year",edition);
    if(scope.value)url.searchParams.set("origin",scope.value);
    return url;
  }
  function evidence(firm,edition){
    const link=node("a",edition+" row ↗");
    link.setAttribute("aria-label","Open "+edition+" row for "+firm[0]+" in a new tab");
    const url=report(edition);
    url.hash="entry="+encodeURIComponent(JSON.stringify(firm));
    link.href=url.href;link.target="_blank";link.rel="noopener";
    return link;
  }
  function sources(){
    const workbook=scope.value?"Major Importers by HS6, country":"Major Importers by HS6";
    const match="Find HS "+code+(scope.value?" and "+scope.value:"")+" in “"+workbook+"”.";
    labels.replaceChildren(node("p",match),...selected.map((y,i)=>{
      const entry=node("div"),source=receipts[y],file=source?.files?.[workbook];
      entry.append(node("p",y+" · "+(result.labels[i]||"No description supplied for this year")));
      const url=report(y);
      url.hash=result.counts[i]?(scope.value?"origins":"national"):"sources";
      const link=node("a",y+(result.counts[i]?" report":" sources"));
      link.href=url.href;
      entry.append(link);
      if(file?.startsWith("https://")){
        const sourceLink=node("a","ISED "+y+" workbook ↗");
        sourceLink.href=file;
        entry.append(" · ",sourceLink);
        if(source.checked_at)entry.append(node("span","Checked "+source.checked_at.slice(0,10),"meta"));
      }
      return entry;
    }));
  }
  function append(){
    for(const firm of filtered.slice(n,n+batch)){
      const li=node("li"),links=node("div",undefined,"links");
      const identity=node("div");
      identity.append(node("strong",firm[0]),node("span",firm.slice(1).filter(Boolean).join(", ")||"Location not supplied","meta"));
      if(group!=="later")links.append(evidence(firm,selected[0]));
      if(group!=="earlier")links.append(evidence(firm,selected[1]));
      li.append(identity,links);
      const other=group!=="both"&&similar.get(firm);
      if(other){
        const review=node("p","Similar spelling in the same location · ","meta");
        const link=evidence(other,group==="later"?selected[0]:selected[1]);
        link.textContent=other[0]+" ("+(group==="later"?selected[0]:selected[1])+")";
        review.append(link,". Counted separately.");
        li.append(review);
      }
      rows.append(li);
      n++;
    }
    more.hidden=n===filtered.length;
    const active=groups.querySelector('[aria-pressed="true"] span').textContent;
    shown.textContent=active+" · "+(filtered.length?"Showing "+fmt(n)+" of "+entries(filtered.length):
      "No matches. Try another group or clear your search.");
  }
  function filter(autoSwitch=false){
    const term=search.value.trim();
    clear.hidden=!term;
    let firstMatch;
    for(const button of groups.children){
      const key=button.dataset.group,allRows=result.groups[key];
      const matchesHere=term?allRows.filter(row=>matches(row.join(" "),term)):allRows;
      button.querySelector("small").textContent=term?fmt(matchesHere.length)+" found":"";
      if(!firstMatch && matchesHere.length)firstMatch=key;
      if(key===group)filtered=matchesHere;
    }
    if(autoSwitch&&!filtered.length&&firstMatch)return pick(firstMatch);
    rows.replaceChildren();n=0;append();
  }
  function setLink(){
    copied.replaceChildren();
    // Do not copy an unknown origin supplied by an outside link.
    const invalid=scope.value && !selected.some(y=>Object.hasOwn(years[y].origins,scope.value));
    sharing.hidden=links.hidden=Boolean(invalid);
    if(invalid){share.removeAttribute("href");return;}
    share.href=comparisonLink(productURL,selected,scope.value,result.groups?group:"");
  }
  function pick(key){
    group=key;
    for(const button of groups.children)button.setAttribute("aria-pressed",String(button.dataset.group===group));
    setLink();filter();
  }
  function drawBars(names){
    chart.replaceChildren();
    for(const [i,{parts,total}] of listBars(result).entries()){
      const rail=node("div",undefined,"compare-rail");
      for(const part of parts){
        const button=node("button");
        button.dataset.part=part.group;
        button.style.width=part.width+"%";
        const label=selected[i]+" list · "+entries(part.count)+" · "+names[part.group];
        button.title=label;
        button.setAttribute("aria-label",label);
        button.setAttribute("aria-controls",rows.id);
        button.onclick=()=>{
          pick(part.group);
          groups.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
        };
        rail.append(button);
      }
      chart.append(node("span",selected[i]),rail,node("strong",fmt(total)));
    }
  }
  function render(preferred){
    selected=[from.value,to.value];
    search.value="";
    const yearRows=selected.map(y=>years[y]);
    result=compareLists(...yearRows,scope.value);
    const {counts:[a,b],groups:sets}=result;
    warning.hidden=result.wording==="same";
    const missing=selected.filter((y,i)=>!result.labels[i]);
    warning.textContent=result.wording==="missing"?missing.join(" and ")+(missing.length===1?" description missing.":" descriptions missing.")+" Compared by HS code.":"The descriptions differ. Check the wording before treating the products as identical.";
    sources();
    results.hidden=download.hidden=find.hidden=rows.hidden=more.hidden=!sets;
    emptyHelp.hidden=true;
    if(!sets){
      const absent=selected.filter((y,i)=>!result.counts[i]);
      answer.textContent="No published list for "+absent.join(" or ")+". Missing listings cannot tell us whether imports stopped.";
      const alternative=[...scope.options].find(option=>yearRows.every(record=>
        (option.value?Object.hasOwn(record.origins,option.value)&&record.origins[option.value]:record.national)?.length));
      if(alternative){
        emptyHelp.textContent="Compare "+(alternative.value||"national lists")+" →";
        emptyHelp.hidden=false;
        emptyHelp.onclick=()=>{scope.value=alternative.value;render();scope.focus();};
      }
      setLink();return;
    }
    similar=possibleVariants(sets);
    const count=sets.both.length;
    answer.textContent=entries(a)+" in "+from.value+" and "+fmt(b)+" in "+to.value+". "+(count===1?"One entry appears":fmt(count)+" entries appear")+" in both lists.";
    const names={both:"Both years",later:to.value+" only",earlier:from.value+" only"};
    drawBars(names);
    groups.replaceChildren();
    for(const [key,items] of Object.entries(sets)){
      const button=node("button");
      button.disabled=!items.length;
      button.setAttribute("aria-controls",rows.id);
      button.append(node("span",names[key]),node("b",fmt(items.length)),node("small"));
      button.dataset.group=key;button.onclick=()=>pick(key);
      groups.append(button);
    }
    pick(Object.hasOwn(sets,preferred)&&sets[preferred].length?preferred:Object.keys(sets).find(k=>sets[k].length));
  }
  function setScope(origin,preferred){
    const selectedYears=[from.value,to.value],records=selectedYears.map(y=>years[y]);
    const places=[...new Set(records.flatMap(r=>Object.keys(r.origins)))].sort((a,b)=>a.localeCompare(b));
    const options=["",...places].map(name=>{
      const absent=selectedYears.filter((_,i)=>!(name?records[i].origins[name]:records[i].national)?.length);
      return [name,(name||"National")+(absent.length?" · no "+absent.join(" or ")+" list":"")];
    });
    if(origin&&!places.includes(origin))options.push([origin,origin+" (unavailable)"]);
    choices(scope,options,origin);render(preferred);
  }
  const previous=all[Math.max(0,all.indexOf(year)-1)];
  choices(from,all.slice(0,-1).map(y=>[y,y]),query.get("from")||previous);
  setLater(query.get("to")||(year>from.value?year:all.at(-1)));
  from.onchange=()=>{setLater(to.value);setScope(scope.value);};
  to.onchange=()=>setScope(scope.value);
  scope.onchange=()=>render();
  search.oninput=()=>filter(true);
  search.onkeydown=e=>{
    if(e.key==="Enter"&&!e.isComposing)rows.querySelector("a")?.focus();
  };
  clear.onclick=()=>{search.value="";filter();search.focus();};
  more.onclick=()=>{
    const start=n;append();rows.children[start]?.querySelector("a")?.focus();
  };
  copy.onclick=async()=>{
    const url=share.href;
    try{
      await navigator.clipboard.writeText(url);
      if(share.href===url)copied.textContent="Comparison link copied. Search text stays here.";
    }catch{
      if(share.href!==url)return;
      const input=node("input");
      input.setAttribute("aria-label","Comparison link");
      input.readOnly=true;input.value=url;
      copied.replaceChildren("Copy this link manually",input);input.select();
    }
  };
  download.onclick=()=>{
    const a=node("a");
    a.href=URL.createObjectURL(new Blob(["\ufeff",comparisonCSV(result,selected,scope.value,code)],{type:"text/csv;charset=utf-8"}));
    a.download="importers-"+code+"-"+selected.join("-")+".csv";
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  };
  const requested=query.get("from")||query.get("to");
  if(requested&&(query.get("from")!==from.value||query.get("to")!==to.value)){
    body.prepend(node("p","The requested years are unavailable. Check the selected years below.","comparison-warning"));
  }
  setScope(query.get("origin")||"",query.get("group"));
  // An unavailable workbook receipt must not block the local comparison.
  fetch(root+"data/editions.json").then(r=>r.ok?r.json():null).then(data=>{
    if(data?.years){receipts=data.years;sources();}
  }).catch(()=>{});
}
