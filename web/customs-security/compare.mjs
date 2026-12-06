import {examples,security} from './model.mjs';
const el=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const money=n=>n.toLocaleString('en-CA',{style:'currency',currency:'CAD',minimumFractionDigits:Number.isInteger(n)?0:2});
const fields=[],bars=[];
for(let i=0;i<12;i++){
  const label=document.createElement('label'),field=document.createElement('input'),bar=document.createElement('span');
  field.type='number';field.min='0';field.step='1';field.max='999999999999';field.required=true;
  field.addEventListener('input',render);
  label.textContent='Month '+(i+1);
  label.append(field);el('balances').append(label);fields.push(field);
  const slot=document.createElement('div');
  slot.append(bar,document.createTextNode(String(i+1)));
  el('months').append(slot);bars.push(bar);
}
function load(values){
  fields.forEach((f,i)=>f.value=String(values[i]));
  render();
}
function render(){
  const values=fields.map(f=>f.valueAsNumber),q=security(values);
  for(const b of document.querySelectorAll('[data-example]')){
    b.setAttribute('aria-pressed',String(examples[b.dataset.example].every((v,i)=>v===values[i])));
  }
  el('problem').hidden=!!q;el('out').hidden=!q;el('months').hidden=!q;
  if(!q)return;
  for(const [i,bar] of bars.entries()){
    bar.style.height=(100*values[i]/q.peak)+'%';
    bar.classList.toggle('peak',values[i]===q.peak);
  }
  const all=values.every(v=>v===q.peak);
  const high=all?'Every month':values.map((v,i)=>v===q.peak?i+1:null).filter(Boolean).join(', ');
  el('highest').textContent=(all?high:'Peak month '+high)+' · '+money(q.peak);
  el('average').textContent='Average monthly balance '+money(q.mean);
  for(const key of ['deposit','agreement']){
    el(key).textContent=money(q[key]);
    el(key+'Bar').style.width=(100*q[key]/Math.max(q.deposit,q.agreement))+'%';
  }
  el('why').textContent=q.peak<10000?'Half the peak is '+money(q.peak/2)+'. The $5,000 minimum applies to written security only.':
    q.peak>10000000?'The $10 million ceiling limits the deposit'+(q.peak>20000000?' and written coverage.':'. Written coverage is half the peak here.'):
    'The deposit covers the full peak balance. Each dollar of written coverage can secure two dollars of debt.';
}
for(const b of document.querySelectorAll('[data-example]'))b.onclick=()=>load(examples[b.dataset.example]);
load(Object.hasOwn(examples,params.get('example'))?examples[params.get('example')]:examples.rush);
el('lab').hidden=false;
