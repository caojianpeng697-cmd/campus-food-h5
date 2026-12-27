'use strict'
let campusFilter='',acceptSnapshot=null
const shippedQty=p=>p.weight??p.qty
const lineAmount=(p,n=shippedQty(p))=>Math.round(Math.round(p.price*100)*Math.round(n*100)/100)/100
const suppliedAmount=o=>sum(o.lines,p=>lineAmount(p))
const orderValue=o=>o.receivedTotal??(o.issue?sum(o.lines,p=>lineAmount(p,o.issue.actual[p.id])):suppliedAmount(o))
const readyToShip=o=>o.lines.every(p=>!p.weighable||p.weight>0)
const campusTag=c=>`<span class="campusTag ${c==='西校区'?'rail':''}">${esc(c)}</span>`
const campusSelect=()=>select('campusFilter',['','东校区','西校区'],campusFilter,'全部校区').replaceAll('>东校区<','>东校区<').replaceAll('>西校区<','>西校区<')
function supplierRows(){
 return orders().filter(o=>!campusFilter||o.campus===campusFilter)
}
function pickingDate(){
 const rows=supplierRows()
 return date||rows.filter(o=>['待接单','分拣中','待取货'].includes(o.status)).map(o=>o.date).sort()[0]||S.earliestDate
}
function prepOrders(){
 const d=pickingDate()
 return supplierRows().filter(o=>o.date===d&&o.status!=='已取消')
}
function prepBar(){
 const rows=prepOrders(), pending=rows.filter(o=>o.status==='待接单')
 return `<div class="prepBar box"><div class="flex"><label>配送日 <input id="pickDate" aria-label="配送日期" type="date" value="${pickingDate()}"></label>${campusSelect()}</div>
 <div class="flex"><button class="primary" data-act="askAcceptAll" ${pending.length?'':'disabled'}>一键全部接单（${pending.length}）</button>
 ${page==='pick'?btn('打印备货单','prepPrint','','btn')+btn('打印配送单','slips','','btn'):btn('备货汇总','toPrep','','btn')}</div></div>`
}
function askAcceptAll(){
 const rows=prepOrders().filter(o=>o.status==='待接单')
 if(!rows.length)return toast('当前没有待接订单')
 acceptSnapshot={supplier:account,date:pickingDate(),campus:campusFilter||'全部',items:rows.map(o=>({id:o.id,expectedItems:o.lines.map(({id,qty})=>({id,qty}))}))}
 modal('确认全部接单',`<h3>${esc(account)} · ${pickingDate()} 配送</h3><small>仅接收以下订单，接单后商户不能再改量。</small>
 ${rows.map(o=>`<div class="itemrow">${campusTag(o.campus)}<div>${esc(o.store)}<small>${esc(o.id)} · ${o.lines.length} 项</small></div><b>${money(o.total)}</b></div>`).join('')}`,btn('取消','close')+btn('确认接单（'+rows.length+'）','acceptAll','','primary'))
}
function prepSummary(rows){
 const goods=new Map()
 for(const o of rows)for(const p of o.lines){
   if(!goods.has(p.id))goods.set(p.id,{p,qty:0,lines:[]})
   const item=goods.get(p.id)
   item.qty+=p.qty
   item.lines.push({o,p})
 }
 return Array.from(goods.values(),({p,qty,lines})=>{
   const known=lines.every(x=>!x.p.weighable||x.p.weight!=null)
   return `<div class="prepItem"><div class="apart"><div class="flex">${thumb(p)}<div><b>${esc(p.name)}</b><small>${esc(specName(p))}</small></div></div>
   <div class="prepRight">订购 <b>${qty} ${esc(p.unit)}</b><small>${known?'实配 '+sum(lines,x=>shippedQty(x.p))+esc(p.unit):'待称重'}</small></div></div>
   ${lines.map(({o,p})=>`<button class="apart prepLine" data-act="detail" data-id="${esc(o.id)}"><span>${esc(o.store)}</span><span>${p.qty}${esc(p.unit)}${p.weight!=null?' · 实配 '+p.weight+esc(p.unit):''} ›</span></button>`).join('')}</div>`
 }).join('')
}
function pickList(){
 const selected=prepOrders(),accepted=selected.filter(o=>o.status!=='待接单'),pending=selected.length-accepted.length
 const tabs=['东校区','西校区'].filter(c=>!campusFilter||c===campusFilter)
 return prepBar()+`<p class="prepHint">已接 ${accepted.length} 单，含已发货订单。${pending?'另有 '+pending+' 单待接，暂不计入备货。':''}</p>`+
 (accepted.length?tabs.map(c=>{
  const rows=accepted.filter(o=>o.campus===c)
  if(!rows.length)return ''
  return `<section class="prepBlock box"><div class="apart"><h2>${campusTag(c)}　${rows.length} 单</h2>${btn('打印本校区配送单','slips',c,'link')}</div>
  <h3>按档口分拣</h3>${rows.map(o=>`<div class="prepOrder apart"><div><b>${esc(o.store)}</b>　${pill(o.status)}
  <small>${esc(o.id)} · ${o.lines.length} 项 · ${money(suppliedAmount(o))}</small></div>
  <div class="flex">${btn(o.status==='分拣中'?(readyToShip(o)?'发货':'录实重'):'查看','detail',o.id,o.status==='分拣中'?'primary':'link')}${btn('打印','oneSlip',o.id,'btn')}</div></div>`).join('')}
  <h3>食材汇总</h3><div class="prepGrid">${prepSummary(rows)}</div></section>`
 }).join(''):box('',empty('该配送日暂无已接订单')))
}
function printSelected(mode,campus){
 const list=prepOrders().filter(o=>o.status!=='待接单'&&(!campus||o.campus===campus))
 if(!list.length)return toast('暂无可打印的已接订单')
 if(mode==='prepPrint')return printPrep(list)
 if(list.some(o=>o.status==='分拣中'&&!readyToShip(o)))return toast('请先录完实配量，再打印配送单。分拣前可打印备货单。')
 printSlips(list)
}
function weighing(o){
 return o.lines.map((p,i)=>`<div class="weighLine"><div><b>${esc(p.name)}</b><small>订购 ${p.qty}${esc(p.unit)} · ${money(p.price)}/${esc(p.unit)}</small></div>
 ${p.weighable?`<label><input type="number" step="0.01" min="0.01" required inputmode="decimal" data-weight="${i}" aria-label="${esc(p.name)}实配量" value="${p.weight??''}" placeholder="实配量"> ${esc(p.unit)}</label>`:`<span>${p.qty}${esc(p.unit)}</span>`}
 <b data-cost="${i}">${!p.weighable||p.weight!=null?money(lineAmount(p)):'—'}</b></div>`).join('')+
 `<div class="apart total">实配合计<b id="weighedTotal">${readyToShip(o)?money(suppliedAmount(o)):'待称重'}</b></div>`
}
function readWeights(o){
 return Array.from(panel.querySelectorAll('[data-weight]'),input=>({id:o.lines[input.dataset.weight].id,weight:input.valueAsNumber}))
}
function bindWeights(o){
 const fields=panel.querySelectorAll('[data-weight]')
 function update(){
   const valid=Array.from(fields).every(input=>input.validity.valid)
   const weights=new Map(readWeights(o).map(p=>[p.id,p.weight]))
   for(const field of fields){
     const p=o.lines[field.dataset.weight]
     panel.querySelector('[data-cost="'+field.dataset.weight+'"]').textContent=field.validity.valid?money(lineAmount(p,field.valueAsNumber)):'—'
   }
   $('#weighedTotal').textContent=valid?money(sum(o.lines,p=>lineAmount(p,weights.get(p.id)??p.qty))):'待称重'
   const dirty=Array.from(fields).some(el=>el.valueAsNumber!==o.lines[el.dataset.weight].weight)
   for(const el of panel.querySelectorAll('[data-act=ship],[data-act=oneSlip]'))el.disabled=dirty||!valid
 }
 fields.forEach(field=>field.addEventListener('input',update))
 update()
}
