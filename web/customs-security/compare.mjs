import {examples,security} from './model.mjs';
const el=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const money=n=>n.toLocaleString('en-CA',{style:'currency',currency:'CAD',minimumFractionDigits:Number.isInteger(n)?0:2});
const fields=[],bars=[],buttons=[];
const editor=el('edit-months');
const preview=el('month-readout');
function editMonth(i){
  editor.open=true;
  const input=fields[i];
  input.focus({preventScroll:true});
  input.select();
  input.scrollIntoView({block:'center'});
}
el('open-balances').onclick=event=>{
  event.preventDefault();
  editMonth(0);
};
function readMonth(i){
  preview.textContent='Month '+(i+1)+' · '+money(fields[i].valueAsNumber);
}
for(let i=0;i<12;i++){
  const label=document.createElement('label'),field=document.createElement('input'),bar=document.createElement('span');
  field.type='number';field.min='0';field.step='1';field.max='999999999999';field.required=true;
  field.autocomplete='off';
  field.inputMode='numeric';
  field.addEventListener('input',render);
  label.textContent='Month '+(i+1);
  label.append(field);el('balances').append(label);fields.push(field);
  const slot=document.createElement('button');
  const track=document.createElement('span');
  slot.type='button';
  slot.tabIndex=i===0?0:-1;
  slot.setAttribute('aria-controls','edit-months');
  slot.addEventListener('focus',()=>{
    buttons.forEach((button,j)=>{button.tabIndex=i===j?0:-1;});
    readMonth(i);
  });
  slot.addEventListener('pointerenter',()=>readMonth(i));
  slot.addEventListener('click',()=>editMonth(i));
  slot.addEventListener('keydown',event=>{
    const last=buttons.length-1;
    const index={ArrowLeft:i?i-1:last,ArrowRight:i===last?0:i+1,Home:0,End:last}[event.key];
    if(!Number.isInteger(index))return;
    event.preventDefault();
    buttons[index].focus();
  });
  track.append(bar);
  slot.append(track,document.createTextNode(String(i+1)));
  el('months').append(slot);bars.push(bar);buttons.push(slot);
}
el('months').addEventListener('pointerleave',()=>{
  const i=buttons.indexOf(document.activeElement);
  if(i>=0)readMonth(i);
  else preview.textContent='';
});
el('months').addEventListener('focusout',()=>{preview.textContent='';});

function load(values){
  fields.forEach((f,i)=>f.value=String(values[i]));
  render();
}
function render(){
  const values=fields.map(f=>f.valueAsNumber),q=security(values);
  for(const b of document.querySelectorAll('[data-example]')){
    b.setAttribute('aria-pressed',String(examples[b.dataset.example].every((v,i)=>v===values[i])));
  }
  // Keep the input grid in place when a balance is temporarily empty.
  if(!q&&!el('out').hidden)el('problem').style.minHeight=el('out').offsetHeight+'px';
  el('problem').hidden=!!q;
  el('out').hidden=!q;
  preview.textContent='';
  fields.forEach(field=>field.setAttribute('aria-invalid',String(!field.validity.valid)));
  const invalid=fields.findIndex(field=>!field.validity.valid);
  el('field-status').textContent=q?'':invalid<0?'Enter at least one positive amount.':
    'Check month '+(invalid+1)+'. Enter a whole dollar amount from 0 to 999,999,999,999.';
  if(!q)return;
  for(const [i,bar] of bars.entries()){
    bar.style.height=(100*values[i]/q.peak)+'%';
    bar.classList.toggle('peak',values[i]===q.peak);
    buttons[i].setAttribute('aria-label','Edit month '+(i+1)+', '+money(values[i])+(values[i]===q.peak?', peak balance':''));
  }
  const high=values.map((v,i)=>v===q.peak?i+1:null).filter(Boolean);
  const all=high.length===values.length;
  el('peak-label').textContent=all?'Peak · All months':('Peak · Month'+(high.length===1?'':'s')+' '+high.join(', '));
  el('highest').textContent=money(q.peak);
  el('average').textContent=money(q.mean);
  el('highest').classList.toggle('large',el('highest').textContent.length>12||el('average').textContent.length>12);
  for(const key of ['deposit','agreement']){
    el(key).textContent=money(q[key]);
    el(key+'Bar').style.width=(100*q[key]/Math.max(q.deposit,q.agreement))+'%';
  }
  el('why').textContent=q.peak<10000?'Half the peak is '+money(q.peak/2)+'. The $5,000 minimum applies to written security only.':
    q.peak>10000000?'The $10 million ceiling limits the deposit'+(q.peak>20000000?' and written coverage.':'. Written coverage is half the peak here.'):
    'The deposit covers the full peak balance. Each dollar of written coverage can secure two dollars of debt.';
}
el('review-amounts').onclick=()=>{
  if(el('out').hidden){
    const invalid=fields.findIndex(field=>!field.validity.valid);
    editMonth(invalid<0?0:invalid);
    return;
  }
  editor.open=false;
  el('out').focus({preventScroll:true});
  el('lab').scrollIntoView({block:'start'});
};
for(const b of document.querySelectorAll('[data-example]'))b.onclick=()=>load(examples[b.dataset.example]);
load(Object.hasOwn(examples,params.get('example'))?examples[params.get('example')]:examples.rush);
el('lab').hidden=false;
