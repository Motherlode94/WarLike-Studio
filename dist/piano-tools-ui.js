// Small non-modal tool window (like FL's Strum / Arpeggiator / Randomizer dialogs):
// every change previews live on the notes; Accept keeps it, Cancel restores.
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let dialog=null,current=null;
export function closeToolDialog(){if(dialog?.open)dialog.close();}
export function openToolDialog({title,hint='',fields,preview,apply,cancel}){
  if(current){current.cancel?.();current=null;}
  if(!dialog){dialog=document.createElement('dialog');dialog.className='pr-tool-dialog';document.body.append(dialog);dialog.addEventListener('close',()=>{if(current){current.cancel?.();current=null;}});}
  const values=Object.fromEntries(fields.map(f=>[f.key,f.value]));
  const fmt=(f,v)=>f.format?f.format(v):String(v);
  dialog.innerHTML=`<header><strong>${esc(title)}</strong><button type="button" data-tool-close aria-label="Fermer">×</button></header>${hint?`<p>${esc(hint)}</p>`:''}<div class="pr-tool-fields">${fields.map(f=>f.type==='select'?`<label>${esc(f.label)}<select data-tool-field="${f.key}">${f.options.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(f.value)?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`:f.type==='check'?`<label class="pr-tool-check"><input type="checkbox" data-tool-field="${f.key}" ${f.value?'checked':''}> ${esc(f.label)}</label>`:`<label>${esc(f.label)}<span><input type="range" min="${f.min}" max="${f.max}" step="${f.step}" value="${f.value}" data-tool-field="${f.key}"><output data-tool-out="${f.key}">${esc(fmt(f,f.value))}</output></span></label>`).join('')}</div><footer><button type="button" class="outline-btn" data-tool-cancel>Annuler</button><button type="button" class="primary-btn" data-tool-apply>Accepter</button></footer>`;
  current={cancel};
  const run=()=>{try{preview(values);}catch(error){dialog.querySelector('p.pr-tool-error')?.remove();dialog.querySelector('footer').insertAdjacentHTML('beforebegin',`<p class="pr-tool-error">${esc(error.message)}</p>`);}};
  dialog.querySelectorAll('[data-tool-field]').forEach(el=>{const f=fields.find(x=>x.key===el.dataset.toolField);el.addEventListener(f.type==='range'||!f.type?'input':'change',()=>{dialog.querySelector('p.pr-tool-error')?.remove();values[f.key]=f.type==='check'?el.checked:f.type==='select'?(f.numeric?Number(el.value):el.value):Number(el.value);const out=dialog.querySelector(`[data-tool-out="${f.key}"]`);if(out)out.textContent=fmt(f,values[f.key]);run();});});
  dialog.querySelector('[data-tool-close]').onclick=dialog.querySelector('[data-tool-cancel]').onclick=()=>dialog.close();
  dialog.querySelector('[data-tool-apply]').onclick=()=>{const c=current;current=null;try{apply(values);}catch(error){current=c;return;}dialog.close();};
  if(!dialog.open)dialog.show();run();
}
