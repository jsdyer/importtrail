import { matches, prepareCards, prepareNames, search } from "./model.mjs";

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
  const q=catalog.elements.q, sector=catalog.elements.sector;
  const status=$("search-status"),list=$("matches"),more=$("more");
  let cards=[],names=[],loading,ready=false,failed=false,results=[],shown=0;
  const url=new URL(location.href);
  q.value=url.searchParams.get("q")||"";
  const group=url.searchParams.get("sector");
  if([...sector.options].some(o=>o.value===group))sector.value=group;

  async function load(file){
    if(file==="names" && "DecompressionStream" in window){
      try{
        const packed=await fetch(root+"data/names.json.gz");
        if(packed.ok)return await new Response(packed.body.pipeThrough(new DecompressionStream("gzip"))).json();
      }catch{ /* Some servers decode gzip on delivery. The plain index works there too. */ }
    }
    const response=await fetch(root+"data/"+file+".json");
    if(!response.ok)throw Error("Index unavailable");
    return response.json();
  }
  function showMore(){
    const batch=results.slice(shown,shown+24);
    for(const {card,reason,origin} of batch){
      const a=document.createElement("a");
      a.className="product";a.dataset.code=card.code;
      const target=new URL(root+"records/hs-"+card.code+"/",location.href);
      if(reason){
        target.searchParams.set(origin?"origin":"firm",reason);
        target.hash=origin?"origins":"matching-firm";
      }
      a.href=target;
      a.append(el("span","HS "+card.code+" · "+card.year,"code"),el("b",card.name),
        el("span",card.national.toLocaleString()+" national entries · "+card.origins+" published origins","meta"));
      if(reason)a.append(el("span",(origin?"Origin · ":"Listed address · ")+reason,"reason"));
      list.append(a);
    }
    shown+=batch.length;
    more.hidden=shown>=results.length;
    more.textContent="Show more products ("+shown.toLocaleString()+" of "+results.length.toLocaleString()+")";
  }
  function render(){
    const term=q.value.trim(), active=Boolean(term||sector.value);
    for(const id of ["featured","directory"])if($(id))$(id).hidden=active;
    list.replaceChildren();shown=0;more.hidden=true;
    if(!active){status.textContent="";return;}
    if(term&&!ready&&!loading&&!failed){
      loading=load("names").then(data=>{names=prepareNames(data);ready=true;})
        .catch(()=>{failed=true;}).finally(()=>{loading=null;render();});
    }
    results=search(cards,names,term,sector.value);
    const count=results.length;
    status.textContent=count?count.toLocaleString()+(count===1?" matching product.":" matching products."):
      loading?"Checking listings…":"No matches here. Try a shorter term, a customs code or another sector.";
    if(term&&loading&&count)status.textContent+=" Checking company and origin lists…";
    if(term&&failed)status.textContent+=" Company, city and origin search could not load. Reload to retry.";
    showMore();
  }
  function filter(){
    const next=new URL(location.href);
    for(const input of [q,sector]){
      if(input.value.trim())next.searchParams.set(input.name,input.value.trim());
      else next.searchParams.delete(input.name);
    }
    history.replaceState(null,"",next);
    render();
  }
  more.onclick=()=>{
    const start=shown;showMore();
    list.children[start]?.focus();
  };
  catalog.oninput=filter;
  catalog.onsubmit=e=>{e.preventDefault();filter();};
  catalog.querySelector("button").onclick=()=>{q.value="";sector.value="";filter();q.focus();};
  $("suggestions").querySelectorAll("button").forEach(button=>button.onclick=()=>{
    q.value=button.textContent;sector.value="";filter();q.focus({preventScroll:true});catalog.scrollIntoView();
  });
  load("catalog").then(rows=>{
    cards=prepareCards(rows);
    catalog.hidden=false;$("suggestions").hidden=false;
    render();
  }).catch(()=>{status.textContent="Search could not load. Browse the product directory by sector below.";});
}

function revealOrigin(){
  if(!location.hash.startsWith("#origin-"))return;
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
if(origin&&(!location.hash||location.hash==="#origins")){
  const detail=[...document.querySelectorAll(".origin")].find(item=>item.dataset.country===origin);
  if(detail)history.replaceState(null,"","#"+detail.id);
}
window.addEventListener("hashchange",revealOrigin);
revealOrigin();

const firm=query.get("firm");
if(firm&&$("national")){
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
    wrap.append(el("h2","Where this entry appears"),el("p",firm));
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
  }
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
if(!earlier&&location.hash.startsWith("#entry=")&&$("national")){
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
