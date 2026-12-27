'use strict'
const phoneOpsActive=()=>mpScreen.matches&&(role==='delivery'||role==='supplier')
const opsTabs={
 supplier:[['tasks','工作台','house'],['orders','订单','clipboard-list'],['pick','备货','list-checks'],['goods','调价','tags'],['bills','月结','receipt-text']],
 delivery:[['delivery','任务','clipboard-list'],['route','路线','route'],['history','记录','history']]
}
mpScreen.addEventListener('change',()=>{
 if(S&&['delivery','supplier'].includes(role)&&!atEntrance()){
  root.className=''
  render()
 }
})
function phoneOpsRender(){
 const driver=role==='delivery',title=pages[page][0]
 root.className='phoneOps '+(driver?'phoneDelivery':'phoneSupplier')
 document.title=title+' · 校园食采'
 const dockItems=opsTabs[role].map(([key,label,img])=>{
  const on=page===key
  const symbol=driver?`<img src="/driver-icons/${img}${on?'':'-off'}.png" width="24" height="24" alt="">`:
   ['house','clipboard-list'].includes(img)?mpIcon(img+(on?'-on':''),24):icon(img,23)
  return `<a href="#${role}/${key}" ${on?'aria-current="page"':''}>${symbol}${label}</a>`
 }).join('')
 root.innerHTML=`<div class="opsTop"><button data-act="logout">退出</button>
 <strong>${title}</strong>${driver?'':`<div class="opsAccount">${esc(account)}</div>`}
 <button data-act="sync" aria-label="同步数据">${icon('refresh-cw',18)}</button></div>
 <div class="live opsLive ${offline?'off':''}">服务断开</div>
 <div id="content">${phoneOpsContent()}</div><div class="mpDock" role="navigation">${dockItems}</div>`
}
function phoneOpsContent(){
 if(role==='delivery')return phoneDriver()
 if(page==='tasks')return phoneWorkbench()
 if(page==='pick'||page==='orders')return phoneSupply()
 return phonePrice()
}
function phoneWorkbench(){
 const selected=prepOrders(),wait=selected.filter(o=>o.status==='待接单')
 const todo=selected.filter(o=>['待接单','分拣中'].includes(o.status))
 const all=supplierRows()
 const line=Array.from({length:7},(_,i)=>{
  const d=day(i-6)
  return {d:d.slice(5).replace('-','/'),v:sum(all.filter(o=>cn(o.createdAt).startsWith(d)&&o.status!=='已取消'),'total')}
 })
 const signed=orders().filter(o=>o.status==='已签收'&&cn(o.receivedAt).startsWith(day().slice(0,7)))
 const cards=todo.map(o=>`<button class="opsTodo" data-act="detail" data-id="${esc(o.id)}">
 <span>${campusTag(o.campus)} <b>${esc(o.store)}</b></span><strong>${o.status==='待接单'?'接单':'分拣'} ${icon('chevron-right',16)}</strong>
 <small>${esc(o.id)} · ${o.lines.length} 种食材</small><b>${money(orderValue(o))}</b></button>`).join('')
 return `<div class="opsHome">
 <div class="opsTime">${mpIcon('clock-3',16)}每日 ${esc(S.cutoff)} 截单 · 最早 ${esc(S.earliestDate.slice(5).replace('-','月'))}日配送</div>
 <div class="prepBar">
 <div class="opsChoose"><label>配送日<input id="pickDate" aria-label="配送日期" type="date" value="${pickingDate()}"></label>${campusSelect()}</div>
 <div class="opsStats">${['待接单','分拣中','待取货'].map(status=>`<button data-stage="${status}"><b>${selected.filter(o=>o.status===status).length}</b>${status}</button>`).join('')}</div>
 <div class="opsActions"><button data-act="askAcceptAll" ${wait.length?'':'disabled'}>一键全部接单 (${wait.length})</button><button data-act="toPrep">备货汇总</button></div>
 </div>
 <div class="opsShortcuts"><a href="#supplier/goods">${icon('tags',21)}商品调价${mpIcon('chevron-right',16)}</a><a href="#supplier/pick">${icon('list-checks',21)}备货打印${mpIcon('chevron-right',16)}</a></div>
 <div class="opsHeading"><b>待办订单 (${todo.length})</b><a href="#supplier/orders">全部订单 ${icon('chevron-right',16)}</a></div>
 ${cards||`<div class="opsBlank">${mpIcon('package-check',32)}当前配送日暂无待办订单</div>`}
 <a class="opsBill" href="#supplier/bills" data-current-month>本月签收金额 <b>${money(sum(signed,'receivedTotal'))}</b>${mpIcon('chevron-right',16)}</a>
 <details><summary>近 7 天订货金额（元）</summary>${chart(line)}</details>
 </div>`
}
document.addEventListener('click',e=>{
 if(!e.target.closest('.opsHome'))return
 if(e.target.closest('[data-current-month]'))month=day().slice(0,7)
 const stage=e.target.closest('[data-stage]')?.dataset.stage
 if(stage)go('orders',JSON.stringify([pickingDate(),campusFilter,stage]))
})
