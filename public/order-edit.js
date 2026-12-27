'use strict'

function directLine(p){
 const label=esc(p.name+' '+p.supplier)
 return `<div class="quickLine">
 <div class="itemrow">${thumb(p)}<div>${foodTitle(p)}<small>${money(p.price)}/${esc(p.unit)}</small></div><b class="linePrice">${money(p.qty*p.price)}</b></div>
 <div class="apart quickActions"><button type="button" data-step="remove" aria-label="删除${label}">删除</button>
 <div class="qty"><button type="button" data-step="-1" aria-label="减少${label}">${icon('minus',17)}</button>
 <input class="orderQty" type="text" inputmode="numeric" aria-label="${label}数量" value="${p.qty}"><button type="button" data-step="1" aria-label="增加${label}">${icon('plus',17)}</button></div></div></div>`
}
function attachDirectEdit(g){
 const wrap=$('#quickLines')
 const rows=g.active.filter(o=>o.editable).map(o=>({
   id:o.id,original:o.lines.map(({id,qty})=>({id,qty})),items:o.lines.map(({id,qty})=>({id,qty}))
 }))
 const entries=rows.flatMap(r=>r.items)
 const total=$('#quickTotal'),status=$('#saveInfo')
 const scope=scopeVersion
 let cents=Math.round(g.total*100),busy=false,timer,closing=false,after=null
 const same=(a,b)=>a.length===b.length&&a.every((p,i)=>p.id===b[i].id&&p.qty===b[i].qty)
 const products=g.active.filter(o=>o.editable).flatMap(o=>o.lines.map(p=>({...p,supplier:o.supplier})))
 const prices=products.map(p=>Math.round(p.price*100))
 function finish(failed=false){
   sending=false
   panel.removeEventListener('cancel',onCancel)
   if(scope!==scopeVersion||!wrap.isConnected||!panel.open)return
   render()
   const y=panel.scrollTop
   if(!failed&&after){panel.close();after();return}
   if(closing){panel.close();return}
   if(!failed&&wrap.contains(document.activeElement)&&document.activeElement.matches('.orderQty')&&g.active.every(o=>find(o.id)?.status===o.status)){
     busy=false
     status.textContent='已保存'
     const cancel=panel.querySelector('[data-act=cancelGroup]')
     if(cancel)cancel.disabled=false
     panel.addEventListener('cancel',onCancel)
     return
   }
   merchantDetail(g.id)
   panel.scrollTop=y
 }
 function onCancel(e){
   if(sending){e.preventDefault();closing=true;save()}
 }
 panel.addEventListener('cancel',onCancel)
 panel.addEventListener('close',()=>panel.removeEventListener('cancel',onCancel),{once:true})
 async function save(){
   clearTimeout(timer)
   if(busy)return
   busy=true
   try{
     while(true){
       const changes=rows.map(r=>({id:r.id,expectedItems:r.original,items:r.items.filter(p=>p.qty).map(p=>({...p}))})).filter(c=>!same(c.items,c.expectedItems))
       if(!changes.length)break
       const cancelAll=g.active.length===rows.length&&changes.length===rows.length&&changes.every(c=>!c.items.length)
       const res=await apiFetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},
         body:JSON.stringify({type:'editGroup',orderNo:g.id,changes,cancelAll})})
       const result=await res.json()
       if(!res.ok)throw Error(result.error||'保存失败')
       if(scope!==scopeVersion){sending=false;return}
       S=result
       for(const change of changes)rows.find(r=>r.id===change.id).original=change.items
     }
     clearTimeout(timer)
     finish()
   }catch(err){
     clearTimeout(timer)
     try{
       const res=await apiFetch('/api/state',{cache:'no-store'})
       if(res.ok&&scope===scopeVersion)S=await res.json()
     }catch{}
     finish(true)
     toast(err.message==='Failed to fetch'?'网络异常，请刷新核对数量':err.message)
   }
 }
 wrap.querySelectorAll('.quickLine').forEach((line,i)=>{
   const input=line.querySelector('.orderQty'),item=entries[i]
   input.addEventListener('focus',()=>input.select())
   input.addEventListener('keydown',e=>{
     if(e.key==='Enter'){e.preventDefault();input.blur()}
   })
   input.addEventListener('change',()=>{
     const raw=input.value.trim()
     input.value=item.qty
     if(!/^\d{1,3}$/.test(raw))return toast('请输入 1 至 999 的整数')
     adjust(Number(raw))
   })
   line.addEventListener('click',e=>{
     const button=e.target.closest('[data-step]')
     if(button)adjust(button.dataset.step==='remove'?0:item.qty+Number(button.dataset.step))
   })
   function adjust(qty){
     if(closing||line.hidden||qty===item.qty)return
     if(qty>999)return toast('最多可订 999 份')
     if(qty===0){
       const last=entries.filter(p=>p.qty).length===1&&g.active.length===rows.length
       if(!confirmRemoval(products[i],'订单',last))return
     }
     cents+=(qty-item.qty)*prices[i]
     item.qty=qty
     line.hidden=!qty
     input.value=qty
     line.querySelector('.linePrice').textContent=money(qty*prices[i]/100)
     total.textContent=money(cents/100)
     status.textContent='保存中…'
     sending=true
     const cancel=panel.querySelector('[data-act=cancelGroup]')
     if(cancel)cancel.disabled=true
     clearTimeout(timer)
     timer=setTimeout(save,180)
   }
 })
 wrap.afterSave=fn=>{after=fn;closing=true;save()}
 wrap.closeAfterSave=()=>{closing=true;save()}
}
function openGroupIssue(orderNo){
 const group=orders().filter(o=>(o.orderNo||o.id)===orderNo&&o.status==='待签收')
 if(role!=='merchant'||!group.length)return toast('没有待签收的商品，请刷新订单')
 const entries=group.flatMap(o=>o.lines.map(p=>({o,p,supplied:p.weight??p.qty})))
 const rows=entries.map(({p,o,supplied})=>`
  <div class="gi-line">
   <div class="oe-product">${thumb(p)}<div>${foodTitle(p,o.supplier)}
    <small>${money(p.price)}/${esc(p.unit)}</small>
    <small>原订 ${p.qty}${esc(p.unit)} · 实配 ${supplied}${esc(p.unit)}</small></div></div>
   <label>实收 <input type="number" inputmode="${p.weighable?'decimal':'numeric'}" min="0" required step="${p.weighable?'0.01':'1'}" value="${supplied}"  aria-label="${esc(p.name)}实收数量"> ${esc(p.unit)}</label>
   <label class="gi-quality"><input type="checkbox" aria-label="${esc(p.name)}质量异常">质量异常</label>
  </div>`).join('')
 modal('登记到货异常',`<b>订单号 ${esc(orderNo)}</b>
  <label>异常类型 ${select('reason',['缺货','数量不符','质量问题'],'缺货')}</label>
  <small id="gi-guide"></small>
  <div id="gi-lines">${rows}</div>
  <textarea id="note" required maxlength="200" placeholder="请说明实际到货情况"></textarea>
  <label>现场照片（选填）<input type="file" id="photo" accept="image/*"></label>
  <div class="notice">提交后，异常商品交由校方审核，其余正常到货的商品将一并确认收货。</div>`,
  btn('返回','detail',orderNo,'btn')+btn('提交并确认收货','reportGroup',orderNo,'primary'))
 const list=$('#gi-lines')
 list.snapshot={group,entries,orderNo}
 function updateReason(){
  const type=$('#reason').value
  list.classList.toggle('quality',type==='质量问题')
  $('#gi-guide').textContent=type==='质量问题'?'勾选质量异常的商品，按实际接收数量填写。':'请修改有差异的实收数量，未收到填 0。'
  Array.from(list.children).forEach((row,i)=>{
   const {p,supplied}=entries[i]
   const input=row.querySelector('input[type=number]')
   if(type==='缺货')input.max=supplied
   else if(p.weighable)input.removeAttribute('max')
   else input.max=999
  })
 }
 $('#reason').addEventListener('change',updateReason)
 updateReason()
}
function prepareGroupIssue(data,pic){
 const list=$('#gi-lines')
 if(role!=='merchant'||!list||list.snapshot.orderNo!==data.id||!$('#dialogForm').reportValidity())return false
 const {group,entries,orderNo}=list.snapshot
 const type=$('#reason').value,note=$('#note').value.trim()
 const fail=msg=>{toast(msg);return false}
 if(!note)return fail('请填写异常说明')
 const payloads=new Map(group.map(o=>[o,{actual:{},marked:[],diff:false}]))
 for(const [i,row] of Array.from(list.children).entries()){
  const {o,p,supplied}=entries[i],detail=payloads.get(o)
  const qty=row.querySelector('input[type=number]').valueAsNumber
  if(p.weighable&&(!Number.isFinite(qty)||qty<0||Math.round(qty*100)/100!==qty||!Number.isSafeInteger(Math.round(qty*100)*Math.round(p.price*100))))return fail('请核对实收量，最多填写两位小数')
  const marked=type==='质量问题'&&row.querySelector('input[type=checkbox]').checked
  if(type==='质量问题'&&qty!==supplied&&!marked)return fail('请勾选实收数量发生变化的商品，或选择数量不符')
  if(marked)detail.marked.push(p.name+'（'+money(p.price)+'/'+p.unit+'）')
  if(qty!==supplied)detail.diff=true
  detail.actual[p.id]=qty
 }
 const issues=[]
 for(const [o,{actual,marked,diff}] of payloads){
  if(!diff&&!marked.length)continue
  const text=marked.length?'质量异常商品 '+marked.join('、')+'。'+note:note
  if(text.length>300)return fail('商品名称和说明合计超过 300 字，请缩短说明')
  issues.push({id:o.id,issue:{type,note:text,photos:pic?[pic]:[],actual}})
 }
 if(!issues.length)return fail(type==='质量问题'?'请勾选有质量问题的商品':'请调整有差异的实收数量')
 delete data.id
 Object.assign(data,{type:'reportGroup',orderNo,issues})
 return true
}
