'use strict';
const el = id => document.getElementById(id);
const option = (label, action) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.onclick = action;
  return button;
};
let log = [], dirty = false, version = 0, originalSize = 0;
const fmt = n => String(n).padStart(2,'0');
const iso = d => [d.getFullYear(),fmt(d.getMonth()+1),fmt(d.getDate())].join('-');
function displayDate(row) {
  const d = new Date(row.date+'T'+(row.after || '12:00'));
  const opts = {month:'short',day:'numeric'};
  if (row.date.slice(0,4)!==el('day').value.slice(0,4)) opts.year='numeric';
  const day = row.date===el('day').value ? '' : d.toLocaleDateString('en-US',opts);
  const time = row.after ? d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}) : '';
  return [day,time].filter(Boolean).join(' · ') || 'Any time';
}
function updateSchedule(){
  const follow = el('status').value === 'follow up';
  el('schedule').hidden = !follow;
  el('suggestionBox').hidden = !follow;
  el('suggestions').replaceChildren();
  el('returnDay').disabled = el('after').disabled = !follow;
}
function suggest(){
  const target=el('suggestions');
  target.replaceChildren();
  try {
    const {options,reason}=Door27.suggestReturn(el('note').value,el('day').value);
    if (!options.length) {
      target.textContent=reason || 'Type or dictate a note like “tomorrow after 2 pm”.';
      return;
    }
    const prompt=document.createElement('span');
    prompt.textContent=options.length>1?'Choose AM or PM.':'Check the date before applying.';
    target.append(prompt);
    for(const {date,after} of options) {
      const stamp=new Date(date+'T12:00:00Z');
      const label=stamp.toLocaleDateString('en-US',{
        weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'
      });
      const [hour,minute]=after.split(':');
      const time=after ? (Number(hour)%12||12)+':'+minute+(Number(hour)<12?' AM':' PM') : 'Any time';
      target.append(option('Use '+label+' · '+time,()=>{
        el('returnDay').value=date;
        el('after').value=after;
        target.textContent='Applied to the form. Check the details before saving.';
      }));
    }
  } catch(error) {target.textContent=error.message;}
}
function edit(row){
  el('entry').reset();
  el('warning').textContent='';
  el('address').value=row?.address || '';
  el('returnDay').value=row?.date || el('day').value || iso(new Date());
  el('after').value=row?.after || '';
  el('note').value=row?.note || '';
  updateSchedule();
  el('edit').showModal();
  el(row ? 'status' : 'address').focus();
}
function fill(id,rows){
  const target=el(id);
  target.replaceChildren();
  for(const row of rows){
    const line=document.createElement('div');
    line.className='row';
    const info=document.createElement('div'), address=document.createElement('strong');
    address.textContent=row.address;
    info.append(address);
    const when=document.createElement('time');
    when.dateTime=row.date+(row.after?'T'+row.after:'');
    when.textContent=displayDate(row);
    info.append(when);
    if(row.note){
      const note=document.createElement('span');
      note.textContent=row.note;
      info.append(note);
    }
    const button=option('Update',()=>edit(row));
    button.setAttribute('aria-label','Update '+row.address);
    line.append(info,button);
    target.append(line);
  }
  if(!rows.length) target.textContent='Nothing due at this time.';
}
function render(){
  el('problem').textContent='';
  el('panel').hidden=true;
  el('print').disabled=true;
  el('undo').disabled=log.length<=originalSize;
  el('save').disabled=!log.length;
  el('changes').textContent=dirty?'Changes are in this tab. Save a CSV before leaving.':'';
  try{
    const {due,later,missed,blocked,finished,unique}=Door27.plan(log,el('day').value,el('clock').value);
    el('heading').textContent=due.length+' ready to visit';
    el('next').textContent=el('clock').value==='14:00' && el('day').value==='2026-06-13'
      ? 'Go back to 1:59 pm' : 'Jump to Saturday at 2 pm';
    el('stats').textContent=unique+' total · '+finished+' booked or closed · '+blocked+' do not knock';
    el('futureCount').textContent='Later ('+later.length+')';
    el('missedCount').textContent='Confirm a new time ('+missed.length+')';
    fill('rows',due);
    fill('later',later);
    fill('missed',missed);
    el('futureList').hidden=!later.length;
    el('missedList').hidden=!missed.length;
    el('panel').hidden=false;
    el('print').disabled=false;
  }catch(e){el('problem').textContent=e.message;}
}
function now(){
  const d=new Date();
  el('day').value=iso(d);
  el('clock').value=fmt(d.getHours())+':'+fmt(d.getMinutes());
}
function load(rows, name, demo=false) {
  Door27.plan(rows,iso(new Date()));
  log=rows;
  originalSize=log.length;
  dirty=false;
  version++;
  el('source').textContent=name;
  el('demo').hidden=!demo;
  if(demo){el('day').value='2026-06-13';el('clock').value='13:59';}
  else now();
  el('futureList').open=demo;
  el('missedList').open=false;
  render();
}
function confirmLoad(){
  return !dirty || window.confirm('Replace your changes? Save a copy first if you need them.');
}
function sample(){
  if(confirmLoad()) load(Door27.readCSV(sampleText),'Sample visits',true);
}
el('file').onchange=async event=>{
  const file=event.target.files[0];
  event.target.value='';
  if(!file||!confirmLoad()) return;
  const request=++version;
  try{
    const text=await file.text();
    if(request===version) load(Door27.readCSV(text),file.name);
  }catch(e){
    if(request===version) el('problem').textContent='File not loaded. Still showing the previous list. '+e.message;
  }
};
el('entry').onsubmit=event=>{
  event.preventDefault();
  const address=el('address').value.trim(), status=el('status').value;
  const follow=status==='follow up';
  const row={address,status,date:follow?el('returnDay').value:'',after:follow?el('after').value:'',note:el('note').value.trim()};
  try{
    Door27.plan([row],iso(new Date()));
    if(Door27.hasOptOut(log,address)) throw Error('This address is marked do not knock and cannot be added again.');
    if(status==='do not knock'&&!window.confirm('Keep this address off all visit lists for this log?')) return;
    log.push(row);
    el('demo').hidden=true;
    version++;
    dirty=true;
    el('edit').close();
    render();
  }catch(e){el('warning').textContent=e.message;}
};
el('save').onclick=()=>{
  const data=new Blob(['\uFEFF',Door27.writeCSV(log)],{type:'text/csv;charset=utf-8'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(data);
  link.download='door27-'+iso(new Date())+'.csv';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  dirty=false;
  el('changes').textContent='Check your downloaded file before closing this tab.';
};
el('undo').onclick=()=>{
  if(log.length<=originalSize) return;
  if(log.at(-1).status==='do not knock' && !window.confirm('Undo the last do-not-knock request? This can put the address back on the list.')) return;
  log.pop();version++;dirty=true;render();
};
el('reset').onclick=()=>{if(confirmLoad())load([],'My visits');};
el('example').onclick=sample;
el('next').onclick=()=>{
  const rewind=el('day').value==='2026-06-13' && el('clock').value==='14:00';
  el('day').value='2026-06-13';
  el('clock').value=rewind?'13:59':'14:00';
  render();
};
el('now').onclick=()=>{now();render();};
el('day').onchange=el('clock').onchange=render;
el('print').onclick=()=>window.print();
el('add').onclick=()=>edit();
el('cancel').onclick=()=>el('edit').close();
el('status').onchange=updateSchedule;
el('reviewTime').onclick=suggest;
for(const id of ['note','returnDay','after']){
  el(id).oninput=()=>el('suggestions').replaceChildren();
}
window.addEventListener('beforeunload',event=>{
  if(dirty){event.preventDefault();event.returnValue=true;}
});
sample();
