import { matches } from "./model.mjs";
import { handoff } from "./origin-share/model.mjs";

const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{
  const item=document.createElement(tag);
  item.textContent=text;
  if(cls)item.className=cls;
  return item;
};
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
      const {mount}=await import("./compare-panel.mjs?v=2");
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
