import {matches} from "./model.mjs";
import {compareLists,comparisonCSV,possibleVariants} from "./compare.mjs";

function node(tag,content,style){
  const n=document.createElement(tag);
  if(content!==undefined)n.textContent=content;
  if(style)n.className=style;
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

export async function mount(panel,body){
  const {code,year,root}=panel.dataset;
  const response=await fetch(root+'data/products/'+code+'.json');
  if(!response.ok)throw Error("Data unavailable");
  const {years}=await response.json();
  const all=Object.keys(years).sort();
  if(all.length<2||!all.includes(year))throw Error("Edition unavailable");
  const query=new URLSearchParams(location.search);
  const title=node("h3",panel.dataset.product+" · HS "+code);
  const controls=node("div",undefined,"filters");
  const [fromLabel,from]=field("Earlier year","from"),[toLabel,to]=field("Later year","to"),[scopeLabel,scope]=field("List","origin");
  controls.append(fromLabel,toLabel,scopeLabel);
  const warning=node("p",undefined,"comparison-warning");
  const wording=node("details"),labels=node("div");
  wording.append(node("summary","Check both product descriptions"),labels);
  const answer=node("p",undefined,"comparison-answer");
  answer.id="comparison-answer";
  answer.setAttribute("role","status");
  const results=node("div"),groups=node("div",undefined,"comparison-groups");
  const explanation=node("p","An exact match uses the published name, city and province or region. A spelling change, a move or ISED’s selection rules can change the list even when a business keeps importing.","meta");
  const search=node("input");
  search.type="search";search.placeholder="Name or city";search.id="comparison-find";
  const searchLabel=node("label","Narrow this group");
  searchLabel.append(search);
  const shown=node("p",undefined,"meta");shown.setAttribute("role","status");
  const rows=node("ul",undefined,"comparison-rows");
  const more=node("button","Show more entries");
  const download=node("button","Download all groups (CSV)");
  const share=node("a","Link to this comparison");
  const links=node("div",undefined,"links");
  links.append(share,download);
  const find=node("div",undefined,"filters");find.append(searchLabel);
  results.append(groups,explanation,find,shown,rows,more);
  body.replaceChildren(title,answer,controls,warning,wording,results,links);
  let result,selected,group,filtered=[],n=0,similar;
  function setLater(y){
    choices(to,all.filter(k=>k>from.value).map(k=>[k,k]),y);
  }
  function evidence(firm,edition){
    const link=node("a","Open "+edition+" row");
    const url=new URL(root+"records/hs-"+code+"/",location.href);
    url.searchParams.set("year",edition);
    if(scope.value)url.searchParams.set("origin",scope.value);
    url.hash="entry="+encodeURIComponent(JSON.stringify(firm));
    link.href=url.href;
    link.target="_blank";link.rel="noopener";
    return link;
  }
  function append(){
    for(const firm of filtered.slice(n,n+25)){
      const li=node("li"),sources=node("div",undefined,"links");
      li.append(node("strong",firm[0]),node("span",firm.slice(1).filter(Boolean).join(", ")||"Location not supplied","meta"));
      if(group!=="later")sources.append(evidence(firm,selected[0]));
      if(group!=="earlier")sources.append(evidence(firm,selected[1]));
      li.append(sources);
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
    shown.textContent=filtered.length?"Showing "+fmt(n)+" of "+fmt(filtered.length)+" matching entries.":"No entries in this group match your search.";
  }
  function filter(){
    const narrowed=search.value.trim();
    filtered=result.groups[group].filter(r=>!narrowed||matches(r.join(" "),narrowed));
    rows.replaceChildren();n=0;append();
  }
  function setLink(){
    const url=new URL(root+"records/hs-"+code+"/",location.href);
    url.searchParams.set("from",from.value);url.searchParams.set("to",to.value);
    if(scope.value)url.searchParams.set("origin",scope.value);
    if(result?.groups)url.searchParams.set("group",group);
    url.hash="compare";
    share.href=url.href;
  }
  function pick(key){
    group=key;search.value="";
    for(const button of groups.children)button.setAttribute("aria-pressed",String(button.dataset.group===group));
    setLink();filter();
  }
  function render(preferred){
    selected=[from.value,to.value];
    const yearRows=selected.map(y=>years[y]);
    result=compareLists(...yearRows,scope.value);
    const {counts:[a,b],groups:sets}=result;
    warning.hidden=result.wording==="same";
    const missing=selected.filter((y,i)=>!result.labels[i]);
    warning.textContent=result.wording==="missing"?"No official description for "+missing.join(" or ")+". Match is by product code.":"The descriptions differ. Check the wording before treating these as identical products.";
    labels.replaceChildren(...selected.map((y,i)=>node("p",y+" · "+(result.labels[i]||"No description supplied for this year"))));
    results.hidden=download.hidden=!sets;
    if(!sets){
      answer.textContent="No published list for "+selected.filter((y,i)=>!result.counts[i]).join(" or ")+". Choose another list to compare. Missing listings cannot tell us whether imports stopped.";
      setLink();return;
    }
    similar=possibleVariants(sets);
    const count=sets.both.length;
    answer.textContent=fmt(a)+" entries in "+from.value+" and "+fmt(b)+" in "+to.value+". "+(count===1?"One entry appears":fmt(count)+" entries appear")+" in both lists.";
    const names={both:"Both years",later:to.value+" only",earlier:from.value+" only"};
    groups.replaceChildren();
    for(const [key,items] of Object.entries(sets)){
      const button=node("button");
      button.disabled=!items.length;
      button.append(node("span",names[key]),node("b",fmt(items.length)));
      button.dataset.group=key;button.onclick=()=>pick(key);
      groups.append(button);
    }
    pick(Object.hasOwn(sets,preferred)&&sets[preferred].length?preferred:Object.keys(sets).find(k=>sets[k].length));
  }
  function setScope(origin,preferred){
    const records=[years[from.value],years[to.value]];
    const places=[...new Set(records.flatMap(r=>Object.keys(r.origins)))].sort((a,b)=>a.localeCompare(b));
    const options=[["","National"],...places.map(x=>[x,x])];
    if(origin&&!places.includes(origin))options.push([origin,origin+" (unavailable)"]);
    choices(scope,options,origin);render(preferred);
  }
  const previous=all[Math.max(0,all.indexOf(year)-1)];
  choices(from,all.slice(0,-1).map(y=>[y,y]),query.get("from")||previous);
  setLater(query.get("to")||(year>from.value?year:all.at(-1)));
  from.onchange=()=>{setLater(to.value);setScope(scope.value);};
  to.onchange=()=>setScope(scope.value);
  scope.onchange=()=>render();
  search.oninput=filter;
  more.onclick=append;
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
}
