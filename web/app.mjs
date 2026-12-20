import { matches, prepareCards, prepareNames, prepareValues, search } from "./model.mjs";
import { handoff } from "./origin-share/model.mjs";

const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{
  const item=document.createElement(tag);
  item.textContent=text;
  if(cls)item.className=cls;
  return item;
};
const catalog=$("catalog-filter");
if(catalog){
  const root=catalog.dataset.root;
  const {q,sector,year,origin}=catalog.elements;
  const status=$("search-status"),list=$("matches"),more=$("more");
  const showResults=$("show-results"),editFilters=$("edit-filters");
  const url=new URL(location.href);
  q.value=url.searchParams.get("q")||"";
  const group=url.searchParams.get("sector");
  if([...sector.options].some(o=>o.value===group))sector.value=group;
  const latest=year.value;
  const requested=url.searchParams.get("year");
  if(requested){
    if(![...year.options].some(o=>o.value===requested))year.add(new Option(requested+" (unavailable)",requested));
    year.value=requested;
  }
  let cards=[],values=[],valueError=false,names=[],ready=false,failed=false,loading=false,results=[],shown=0,token=0;
  let selection=url.searchParams.get("origin")||"";
  async function load(file){
    const name=root+"data/"+file+"-"+year.value+".json";
    if("DecompressionStream" in window){
      try{
        const packed=await fetch(name+".gz");
        if(packed.ok)return await new Response(packed.body.pipeThrough(new DecompressionStream("gzip"))).json();
      }catch{ /* Some servers decode gzip on delivery. The plain index works there too. */ }
    }
    const response=await fetch(name);
    if(!response.ok)throw Error("Index unavailable");
    return response.json();
  }
  function showMore(){
    const batch=results.slice(shown,shown+24);
    for(const {card,reason,origin:isOrigin} of batch){
      const a=document.createElement("a");
      a.className="product";a.dataset.code=card.code;
      if(card.valueOnly){
        const target=new URL(root+"origin-share/",location.href);
        target.searchParams.set("code",card.code);
        target.searchParams.set("year",card.year);
        if(origin.value)target.searchParams.set("origin",card.countries[origin.value]);
        a.href=target;
        a.classList.add("values-only");
        a.append(el("span","HS "+card.code+" · "+card.year,"code"),el("b",card.name),
          el("span",(origin.value?origin.value+" · ":"")+"Import values only →","origin-count"),
          el("span","Statistics Canada · No matching company list in this search.","meta"));
        list.append(a);
        continue;
      }
      const target=new URL(root+"records/hs-"+card.code+"/",location.href);
      target.searchParams.set("year",card.year);
      const country=origin.value||(isOrigin?reason:"");
      if(country){
        target.searchParams.set("origin",country);
        target.hash="origins";
      }
      if(reason&&!isOrigin){
        target.searchParams.set("firm",reason);
        target.hash="matching-firm";
      }
      a.href=target;
      a.append(el("span","HS "+card.code+" · "+card.year,"code"),el("b",card.name));
      if(country){
        const count=card.countries[country];
        a.append(el("span",country+" · "+count.toLocaleString()+(count===1?" listed entry":" listed entries"),"origin-count"));
      }else{
        const count=card.national;
        a.append(el("span",(count?count.toLocaleString()+(count===1?" national entry":" national entries"):"No national list")+" · "+card.origins+(card.origins===1?" origin":" origins"),"meta"));
      }
      if(reason&&!isOrigin)a.append(el("span","Listed entry · "+reason,"reason"));
      list.append(a);
    }
    shown+=batch.length;
    more.hidden=shown>=results.length;
    more.textContent="Show more products ("+shown.toLocaleString()+" of "+results.length.toLocaleString()+")";
  }
  function clearResults(active){
    for(const id of ["featured","directory","highlights","suggestions","browse"]){
      if($(id))$(id).hidden=active;
    }
    list.replaceChildren();shown=0;more.hidden=true;
    if(showResults && editFilters)showResults.hidden=editFilters.hidden=true;
  }
  function render(){
    if(!cards.length&&!values.length)return;
    const term=q.value.trim(), active=Boolean(term||sector.value||origin.value||year.value!==latest);
    clearResults(active);
    $("suggestions").hidden=Boolean(term||origin.value);
    if(!active){status.textContent=valueError?"The value search could not load. Reload to retry.":"";return;}
    if(cards.length&&term&&!/^(?:hs\s*)?\d{4}[. -]?\d{2}$/i.test(term)&&!ready&&!loading&&!failed){
      const run=token;
      loading=true;
      load("names").then(data=>{
        if(run===token){names=prepareNames(data);ready=true;}
      }).catch(()=>{if(run===token)failed=true;}).finally(()=>{
        if(run===token){loading=false;render();}
      });
    }
    results=search(cards,names,term,sector.value,origin.value,values);
    const count=results.length;
    status.textContent=count?count.toLocaleString()+(count===1?" matching product":" matching products")+" · "+year.value+
       (origin.value?" · "+origin.value:""):
      loading?"Checking listings…":"No matches here. Try another year, origin or shorter search.";
    if(!cards.length)status.textContent+=" Statistics Canada values only. No importer directory for this year.";
    else if(count&&results.some(r=>r.card.valueOnly)){
      const n=results.filter(r=>r.card.valueOnly).length;
      status.textContent+=" Includes "+n.toLocaleString()+" with import values only.";
    }
    if(valueError){
      if(!count&&!loading)status.textContent="No matching importer list.";
      status.textContent+=" The value search could not load. Reload to retry.";
    }
    if(term&&loading&&count)status.textContent+=" Checking company and origin lists…";
    if(term&&failed)status.textContent+=" Company, city and origin search could not load. Reload to retry.";
    showMore();
    if(showResults && editFilters)showResults.hidden=editFilters.hidden=!count;
  }
  if(showResults)showResults.onclick=()=>list.firstElementChild?.focus();
  if(editFilters)editFilters.onclick=()=>q.focus();
  function setURL(){
    const next=new URL(location.href);
    for(const input of [q,sector,origin,year]){
      if(input.value.trim()&&(input!==year||q.value.trim()||sector.value||origin.value||year.value!==latest))next.searchParams.set(input.name,input.value.trim());
      else next.searchParams.delete(input.name);
    }
    history.replaceState(null,"",next);
  }
  async function edition(country){
    const run=++token;
    ready=failed=loading=false;
    cards=[];values=[];valueError=false;names=[];
    clearResults(true);
    origin.disabled=true;
    status.textContent="Loading the "+year.value+" lists…";
    try{
      const selection=year.value,options=year.selectedOptions[0].dataset;
      if(!/^\d{4}$/.test(selection)||!options.lists)throw Error();
      const listed=options.lists==="1", expected=Number(options.values);
      const [data,extra]=await Promise.all([listed?load("catalog"):[],
        expected?load("value-search").then(d=>prepareValues(d,selection,expected)).catch(()=>null):[]]);
      if(run!==token)return;
      cards=prepareCards(data);
      values=extra??[];
      valueError=extra===null;
      if((listed&&!cards.length)||(!listed&&!values.length)||cards.some(c=>c.year!==selection))throw Error();
      const places=[...new Set([...cards,...values].flatMap(c=>Object.keys(c.countries)))].sort((a,b)=>a.localeCompare(b));
      origin.replaceChildren(new Option("All origins",""),...places.map(place=>new Option(place,place)));
      if(country&&!places.includes(country))origin.add(new Option(country+" (unavailable)",country));
      origin.value=country;
      origin.disabled=false;
      render();
    }catch{
      if(run===token){
        cards=[];values=[];
        clearResults(true);
        $("suggestions").hidden=true;
        status.textContent="That edition is unavailable. Choose another year or clear filters.";
      }
    }finally{catalog.hidden=false;}
  }
  more.onclick=()=>{
    const start=shown;showMore();
    list.children[start]?.focus();
  };
  const filter=()=>{setURL();render();};
  q.oninput=sector.onchange=origin.onchange=filter;
  year.onchange=()=>{setURL();edition(origin.value);};
  catalog.onsubmit=e=>{e.preventDefault();filter();};
  catalog.querySelector("button").onclick=()=>{
    q.value="";sector.value="";origin.value="";
    const reload=year.value!==latest||!cards.length;
    year.value=latest;setURL();
    if(reload)edition("");else render();
    q.focus();
  };
  $("suggestions").querySelectorAll("button").forEach(button=>button.onclick=()=>{
    q.value=button.dataset.product||button.textContent;
    sector.value="";origin.value=button.dataset.source||"";
    filter();q.focus({preventScroll:true});catalog.scrollIntoView({block:"nearest"});
  });
  edition(selection);
}

function revealOrigin(){
  if(wrongYear||!location.hash.startsWith("#origin-"))return;
  const detail=$(location.hash.slice(1));
  if(!detail?.matches("details.origin"))return;
  detail.open=true;
  detail.querySelector("summary").focus({preventScroll:true});
  detail.scrollIntoView({block:"start"});
}
const query=new URLSearchParams(location.search);
// Keep dated evidence links on the same edition when a newer report takes the base URL.
const edition = query.get("year");
const earlier = [...document.querySelectorAll(".years a")].find(a => a.textContent === edition);
if (earlier) {
  const target = new URL(earlier.href);
  target.search = location.search;
  target.hash = location.hash;
  location.replace(target);
}
const origin=query.get("origin");
const picker=$("list-picker");
const wrongYear=picker&&edition&&edition!==picker.dataset.year&&!earlier;
function notice(text){
  const msg=el("p",text,"wrap notice");
  msg.setAttribute("role","status");
  document.querySelector(".hero").before(msg);
}
if(wrongYear){
  notice("The requested year is unavailable for HS "+picker.dataset.code+". This report covers "+picker.dataset.year+".");
}else if(picker&&!earlier){
  const items=[...document.querySelectorAll("details.origin")];
  const menu=$("list-choice"),open=$("read-list"),compare=$("compare-list");
  const year=picker.dataset.year;
  const countryLink=(name,part)=>{
    const url=new URL(location.pathname,location.href);
    url.searchParams.set("year",year);
    if(name)url.searchParams.set("origin",name);
    url.hash=part;
    return url;
  };
  const found=items.find(item=>item.dataset.country===origin);
  menu.add(new Option("National · "+$("national").querySelectorAll("tbody tr").length+" entries",""));
  for(const item of items){
    const name=item.dataset.country;
    menu.add(new Option(item.querySelector("summary").textContent,name));
    const tools=el("div","","detail-actions");
    const share=el("a","Link to "+name+" · "+year);
    share.href=countryLink(name,"origins");
    tools.append(share);
    if($("compare")){
      const a=el("a","Compare years →");
      a.href=countryLink(name,"compare");
      tools.append(a);
    }
    item.querySelector("summary").after(tools);
  }
  if(found)menu.value=origin;
  if(origin&&!found&&location.hash!=="#compare"){
    notice("No published "+origin+" list for this product in "+year+". Choose another origin below.");
  }
  const sync=()=>{
    const selected=items.find(item=>item.dataset.country===menu.value);
    const byValue=$("by-value");
    if(byValue){
      const url=new URL(byValue.dataset.path,location.href);
      const match=Object.entries(JSON.parse(byValue.dataset.names)).find(([,label])=>label===menu.value);
      if(menu.value)url.searchParams.set("origin",match?.[0]??menu.value);
      byValue.href=url.href;
      const tariff=document.querySelector(".trade-tools a");
      if(tariff){
        const code=picker.dataset.code;
        const duty=match&&handoff(code,year,match[0],menu.value,null).duty;
        tariff.href=duty||"https://coolcode.ca/dutycheck/?q="+code;
        tariff.textContent="Find HS "+code+(duty?" from "+menu.value+" · "+year:"")+" in Duty Check →";
      }
    }
    open.href=countryLink(menu.value,selected?.id||"national");
    compare.hidden=!$("compare");
    compare.href=countryLink(menu.value,"compare");
    for(const link of document.querySelectorAll(".years a")){
      const url=new URL(link.href);
      url.searchParams.set("year",link.textContent);
      if(menu.value)url.searchParams.set("origin",menu.value);
      else url.searchParams.delete("origin");
      if(menu.value)url.hash="origins";
      else url.hash="";
      if(query.get("firm")){
        url.searchParams.set("firm",query.get("firm"));
        url.hash="matching-firm";
      }
      link.href=url.href;
    }
  };
  menu.onchange=sync;sync();picker.hidden=false;
  if(found&&(!location.hash||location.hash==="#origins"||/^#origin-\d+$/.test(location.hash)))
    history.replaceState(null,"","#"+found.id);
}
window.addEventListener("hashchange",revealOrigin);
revealOrigin();

const firm=query.get("firm");
if(firm&&$("national")&&!wrongYear&&!earlier){
  const identity=(company,address)=>address==="Location not supplied"?company:company+", "+address;
  const isFirm=li=>identity(li.firstChild.textContent,li.lastChild.textContent)===firm;
  const national=[...document.querySelectorAll("#national tbody tr")].find(row=>
    identity(row.cells[0].textContent,row.cells[1].textContent)===firm);
  const origins=[...document.querySelectorAll("details.origin")].filter(detail=>
    [...detail.querySelectorAll("li")].some(isFirm));
  if(national||origins.length){
    const box=el("section","","section");
    box.id="matching-firm";
    const wrap=el("div","","wrap"),links=el("div","","links");
    wrap.append(el("h2","Where this entry appears · "+picker.dataset.year),el("p",firm));
    if(origin&&!origins.some(item=>item.dataset.country===origin)){
      wrap.append(el("p","The entry is absent from the requested origin list. Its published lists are shown below."));
    }
    if(national){
      national.classList.add("matched");
      const a=el("a","National list");a.href="#national";
      a.onclick=()=>{const input=$("firms-filter").elements.name;input.value=national.cells[0].textContent;input.dispatchEvent(new Event("input"));};
      links.append(a);
    }
    for(const detail of origins){
      const a=el("a",detail.dataset.country);a.href="#"+detail.id;
      for(const li of detail.querySelectorAll("li"))if(isFirm)li.classList.add("matched");
      links.append(a);
    }
    wrap.append(links);box.append(wrap);document.querySelector(".hero").after(box);
    if(location.hash==="#matching-firm")box.scrollIntoView();
  }else notice("That exact entry is unavailable in this year's lists. Check the name, address and trade year.");
}
const nameSearch = document.querySelector("#firms-filter");
if (nameSearch) {
  const input = nameSearch.elements.name;
  const rows = [...document.querySelectorAll("#national tbody tr")];
  nameSearch.hidden = false;
  function filterNames() {
    let count = 0;
    for (const row of rows) {
      row.hidden = !matches(row.textContent, input.value);
      if (!row.hidden) count++;
    }
    document.querySelector("#firms-status").textContent = count + (count === 1 ? " matching entry" : " matching entries");
  }
  input.addEventListener("input", filterNames);
  nameSearch.addEventListener("submit", e => {e.preventDefault(); filterNames();});
  nameSearch.querySelector("button").addEventListener("click", () => {input.value = ""; filterNames(); input.focus();});
}

if($("compare")&&!earlier){
  const panel=$("edition-comparison");
  let loading=false;
  const start=async()=>{
    if(!panel.open||loading)return;
    loading=true;
    try{
      const {mount}=await import("./compare-panel.mjs");
      await mount($("compare"),$("compare-body"));
    }catch{
      loading=false;
      $("compare-body").textContent="Could not load the comparison. Reopen to retry or use the trade year links above.";
    }
  };
  panel.addEventListener("toggle",start);
  if(location.hash==="#compare")panel.open=true;
  addEventListener("hashchange",()=>{if(location.hash==="#compare")panel.open=true;});
}

// Each link carries the published row fields. Never point to a different row if a list is reordered.
if(!earlier&&!wrongYear&&location.hash.startsWith("#entry=")&&$("national")){
  let firm;
  try {firm=JSON.parse(decodeURIComponent(location.hash.slice(7)));} catch {firm=null;}
  const group=origin?[...document.querySelectorAll("details.origin")].find(item=>item.dataset.country===origin):$("national");
  const rows=group?[...group.querySelectorAll(origin?"li":"tbody tr")]:[];
  const found=Array.isArray(firm)&&firm.length===3&&rows.find(row=>{
    const parts=origin?[row.firstChild,row.lastChild]:[...row.cells];
    return parts[0].textContent===firm[0]&&parts[1].textContent===(firm.slice(1).filter(Boolean).join(", ")||"Location not supplied");
  });
  if(found){
    if(origin)group.open=true;
    found.classList.add("matched");
    found.tabIndex=-1;
    found.focus({preventScroll:true});
    found.scrollIntoView({block:"center"});
  }else $("national").before(el("p","This exact entry could not be located. Check the trade year and list.","wrap"));
}
