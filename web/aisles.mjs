// The builder ranks the rows from the same checked files as Origin shares.
// The interactive controls switch among those snapshots without any fetches.
const root = document.getElementById('aisle');
const menu = root.querySelector('.aisle-menu');
const panels = [...root.querySelectorAll('[data-grocery]')];
const link = document.getElementById('aisle-link');
const initial = new URL(location.href);
let active = panels.find(p => p.dataset.grocery === initial.searchParams.get('aisle')) || panels[0];
let year = initial.searchParams.get('pick');

function display(updateAddress) {
  const years = [...active.querySelectorAll('[data-pick]')];
  if (!years.some(b => b.dataset.pick === year)) year = years.at(-1).dataset.pick;
  for (const button of menu.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.aisle === active.dataset.grocery));
  }
  for (const panel of panels) panel.hidden = panel !== active;
  for (const button of years) {
    button.setAttribute('aria-pressed', String(button.dataset.pick === year));
  }
  for (const receipt of active.querySelectorAll('[data-receipt]')) {
    receipt.hidden = receipt.dataset.receipt !== year;
  }
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('aisle', active.dataset.grocery);
  url.searchParams.set('pick', year);
  url.hash = 'aisle';
  link.href = url.href;
  const jump = document.getElementById('aisle-jump');
  jump.textContent = menu.querySelector('button[aria-pressed=true]').dataset.hook + ' ↓';
  if (updateAddress) history.replaceState(null, '', url);
}

for (const button of menu.querySelectorAll('button')) {
  button.onclick = () => {
    active = panels.find(p => p.dataset.grocery === button.dataset.aisle);
    display(true);
  };
}
for (const button of root.querySelectorAll('[data-pick]')) {
  button.disabled = false;
  button.onclick = () => {
    year = button.dataset.pick;
    display(true);
  };
}
menu.hidden = link.hidden = false;
display(false);
if (initial.hash === '#aisle') root.scrollIntoView({block:'start'});
