import {normalize} from './model.mjs';

const number = n => n.toLocaleString('en-CA');
const entryCount = n => number(n) + (n===1 ? ' entry' : ' entries');

// Keep only the public edition and scope. Discard search text, fragments and unrelated parameters.
export function listURL(canonical,year,country) {
  const url = new URL(canonical);
  url.search = new URLSearchParams({year});
  if (country) url.searchParams.set('origin',country);
  url.hash = country ? 'origins' : 'national';
  return url.href;
}

export function citation({year,code,product,country,checked,source,url,rows}) {
  return [
    'Innovation, Science and Economic Development Canada · Canadian Importers Database',
    product+' · HS '+code+' · trade year '+year,
    (country ? 'Country of origin · '+country : 'National list')+' · '+entryCount(rows.length),
    'Workbook checked '+checked+' · '+source,
    'Import Trail · '+url
  ].join('\n');
}

// Export the full selected list. A partial name search must never change its reported size.
export function listCSV({year,code,product,country,checked,source,url,rows}) {
  const cells = [['Trade year','HS6','Product','List','Origin','Importer','Business location',
    'Workbook checked','ISED workbook','Report']];
  for (const [company,location] of rows) {
    cells.push([year,code,product,country?'Product and origin':'National',country,
      company,location,checked,source,url]);
  }
  const quote = value => {
    const text = String(value);
    return '"' + (/^\s*[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"','""') + '"';
  };
  return cells.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}

const get = id => document.getElementById(id);

function enableLists(picker,groups) {
  const menu = get('list-choice'), status = get('list-response');
  const save = get('list-download'), copy = get('list-cite');
  const {code, year, checked} = picker.dataset;
  const product = document.querySelector('.trade-name').textContent;
  const canonical = document.querySelector('link[rel=canonical]').href;
  const national = [...document.querySelectorAll('#national tbody tr')];
  const selected = () => groups.find(item=>item.dataset.country===menu.value);
  function record() {
    const country = menu.value, group = selected();
    const rows = group ?
      [...group.querySelectorAll('li')].map(li=>[li.firstChild.textContent,li.lastChild.textContent]) :
      national.map(row=>[row.cells[0].textContent,row.cells[1].textContent]);
    const source = get(group ? 'origin-evidence' : 'national-evidence').href;
    return {code, year, checked, country, product, source, rows, url:listURL(canonical,year,country)};
  }
  function refresh() {
    status.replaceChildren();
    save.disabled = !(selected()?.querySelector('li') || (!menu.value && national.length));
  }
  menu.addEventListener('change',refresh);
  save.addEventListener('click',()=>{
    const data = record();
    const link = document.createElement('a');
    const file = new Blob(['\uFEFF',listCSV(data)],{type:'text/csv;charset=utf-8'});
    link.href = URL.createObjectURL(file);
    link.download = ['importers',code,year,(data.country||'national').replace(/[^\p{L}\p{N}]+/gu,'-')].join('-')+'.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    status.textContent = 'Complete list · '+(data.country||'National')+' · '+entryCount(data.rows.length);
  });
  copy.addEventListener('click',async()=>{
    const data = record(), text = citation(data);
    try {
      await navigator.clipboard.writeText(text);
      if (data.country===menu.value) status.textContent = 'Citation copied · '+(data.country||'National')+' · '+year;
    } catch {
      if (data.country!==menu.value) return;
      const field = document.createElement('textarea');
      field.readOnly = true;
      field.setAttribute('aria-label','List citation');
      field.value = text;
      status.replaceChildren('Select and copy this citation.',field);
      field.select();
    }
  });
  if (!national.length && groups.length && !menu.value && !location.hash && !new URLSearchParams(location.search).has('origin')) {
    menu.value = groups[0].dataset.country;
    menu.dispatchEvent(new Event('change'));
  }
  refresh();
  picker.querySelector('.list-files').hidden = false;
}

function enableFilters(groups) {
  const filters = get('origin-filters'), country = get('country-find'), firm = get('entry-find');
  const order = get('country-order'), status = get('origin-status'), container = groups[0].parentElement;
  const lists = groups.map(group => {
    const title = group.querySelector('summary');
    return {group,title,label:title.textContent,name:normalize(group.dataset.country),
      rows:[...group.querySelectorAll('li')].map(row=>({
        row,text:normalize(row.firstChild.textContent+' '+row.lastChild.textContent)
      }))};
  });
  let previouslyOpen;
  const terms = input => normalize(input.value).trim().split(/\s+/).filter(Boolean);
  function filter() {
    const place = terms(country), words = terms(firm);
    const active = place.length || words.length;
    if (active && !previouslyOpen) previouslyOpen = new Set(groups.filter(g=>g.open));
    let visible = 0, entries = 0;
    for (const {group,title,label,name,rows} of lists) {
      const located = place.every(word=>name.includes(word));
      let count = 0;
      for (const {row,text} of rows) {
        const match = !words.length || words.every(word=>text.includes(word));
        if (row.hidden===match) row.hidden = !match;
        if (match) count++;
      }
      group.hidden = !located || !count;
      title.textContent = words.length ? label+' · '+number(count)+' matching' : label;
      if (active) group.open = !group.hidden && (words.length>0 || name===normalize(country.value).trim() || previouslyOpen.has(group));
      else if (previouslyOpen) group.open = previouslyOpen.has(group);
      if (!group.hidden) {visible++; entries+=count;}
    }
    if (!active) previouslyOpen = null;
    status.textContent = !visible ? 'No matching lists. Try a shorter name or reset the filters.' :
      number(visible)+(visible===1?' origin':' origins')+' · '+entryCount(entries)+' across these lists. Businesses can repeat.';
  }
  function sort() {
    const sorted = [...lists].sort((a,b)=>(order.value==='size' && b.rows.length-a.rows.length) ||
      a.name.localeCompare(b.name,'en-CA'));
    container.replaceChildren(...sorted.map(item=>item.group));
  }
  function clear() {
    country.value = firm.value = '';
    filter();
  }
  order.addEventListener('change',sort);
  country.addEventListener('input',filter);
  firm.addEventListener('input',filter);
  filters.addEventListener('submit',event=>{
    event.preventDefault();
    const first = groups[0].parentElement.querySelector('details:not([hidden])');
    if (first) {first.open=true;first.querySelector('summary').focus();}
  });
  filters.addEventListener('reset',event=>{
    event.preventDefault();
    order.value='name';
    clear();
    sort();
    country.focus();
  });
  // Opening a list by name should make it the choice for download and citation, too.
  const menu = get('list-choice');
  function selectList(group) {
    if (group && menu.value!==group.dataset.country) {
      menu.value = group.dataset.country;
      menu.dispatchEvent(new Event('change'));
    }
  }
  for (const {title,group} of lists) title.addEventListener('click',()=>{
    if (!group.open) selectList(group);
  });

  // A bar or evidence link opens the complete list, even after a local filter.
  document.querySelectorAll('.ranking a,#matching-firm .links a[href^="#origin-"],#read-list').forEach(link=>{
    link.addEventListener('click',event=>{
      if (event.shiftKey||event.ctrlKey||event.metaKey||event.altKey) return;
      if (!/^#origin-\d+$/.test(link.hash)) return;
      const item = get(link.hash.slice(1));
      if (!item) return;
      if (previouslyOpen) clear();
      item.open = true;
      selectList(item);
    });
  });
  function syncFragment() {
    if (!/^#origin-\d+$/.test(location.hash)) return;
    const target = get(location.hash.slice(1));
    if (!target) return;
    if (previouslyOpen) {
      clear();
      target.open = true;
      target.scrollIntoView({block:'start'});
    }
    selectList(target);
    // A link opened from a different country's report must survive reload.
    const url = new URL(location.href);
    url.searchParams.set('origin',menu.value);
    url.searchParams.set('year',get('list-picker').dataset.year);
    if (url.href!==location.href) history.replaceState(history.state,'',url);
  }
  window.addEventListener('hashchange',syncFragment);
  syncFragment();
  filters.hidden = false;
}

if (typeof document!=='undefined') {
  const picker = get('list-picker'), groups = [...document.querySelectorAll('details.origin')];
  if (picker && !picker.hidden) {
    enableLists(picker,groups);
    if (groups.length) enableFilters(groups);
  }
}
