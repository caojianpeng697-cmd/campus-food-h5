'use strict'

function mobileMine(){
 const current=day().slice(0,7)
 const signed=orders().filter(o=>o.status==='已签收'&&cn(o.receivedAt).startsWith(current))
 const store=S.stores.find(s=>s.name===account)
 const arrow='<img class="mmArrow" src="/icons/chevron-right.png" alt="">'
 const entries=[
   ['clipboard-list-on','我的订单','#merchant/orders'],
   ['heart','我的收藏','#merchant/saved'],
   ['history','常购清单','#merchant/regular'],
   ['map-pin','收货信息','address'],
   ['phone','联系学校','contact']
 ]
 return `<div class="mpMine">
  <button type="button" class="mmAddress" data-mm="address"><img src="/icons/map-pin.png" alt=""><strong>${esc(savedAddress())}</strong>${arrow}</button>
  <a class="mmStatement" href="#merchant/bills" data-mm="current">
   <div class="mmBetween"><span>${current} 已签收金额</span><span>月结账单 ${arrow}</span></div>
   <strong>${money(sum(signed,'receivedTotal'))}</strong>
   <small>已签收 ${groupedOrders(signed).length} 笔 · 学校按月线下结算</small>
  </a>
  <div class="mmMenu">${entries.map(([img,title,to])=>{
    const item=`<img src="/icons/${img}.png" alt="">${title}${arrow}`
    return to.startsWith('#')?`<a href="${to}">${item}</a>`:`<button type="button" data-mm="${to}">${item}</button>`
   }).join('')}</div>
  <div class="mmStore">${esc(store?.campus)} · ${esc(account)}</div>
 </div>`
}

function mobileBills(){
 const store=S.stores.find(s=>s.name===account)
 const signed=billRows()
 const list=groupedOrders(signed)
 return `<div class="mpMine">
  <div class="mmBill">
   <div>${esc(store?.campus)} · ${esc(account)}</div>
   <div class="mmBetween"><input type="month" id="month" aria-label="选择账单月份" value="${esc(month)}"><span>已签收 ${list.length} 笔</span></div>
   <div>本月签收金额（元）</div><strong>${fmt(sum(signed,'receivedTotal'))}</strong>
   <small>学校按月线下结算，仅计入本月已签收金额。</small>
  </div>
  ${list.length?`<div class="mmRecords">
    <div class="mmBetween"><b>签收明细</b>${btn('导出明细','export','','link','download')}</div>
    ${list.map(o=>`<button type="button" class="mmReceipt" data-mm="receipt" data-id="${esc(o.id)}">
     <span>订单号 ${esc(o.id)} ${o.parts.some(p=>p.issue)?'<em>已核实</em>':''}
      <small>${esc(o.lines.map(p=>p.name).join('、'))}</small><small>签收 ${cn(o.receivedAt)}</small>
     </span><strong>${money(o.receivedTotal)}</strong><img src="/icons/chevron-right.png" alt="">
    </button>`).join('')}
   </div>`:`<div class="mmEmpty"><img src="/icons/receipt-text.png" alt=""><b>本月暂无签收记录</b><small>可切换月份，或先查看订单进度。</small><a href="#merchant/orders">查看订单</a></div>`}
 </div>`
}

document.addEventListener('click',e=>{
 const control=e.target.closest('[data-mm]')
 if(!control||role!=='merchant')return
 switch(control.dataset.mm){
  case 'current':month=day().slice(0,7);panel.close();break
  case 'contact':
   modal('联系学校','演示版暂未设置学校联系电话。如需核对采购记录，请查看月结账单。',
     btn('关闭','close')+'<a class="primary" data-mm="current" href="#merchant/bills">查账单</a>')
   break
  case 'address':
   modal('修改收货点',`<label>收货点<input id="mmAddress" maxlength="60" required value="${esc(savedAddress())}" placeholder="校区、餐厅和档口号"></label>`,
    btn('取消','close')+'<button type="button" class="primary" data-mm="save">保存</button>')
   break
  case 'save':{
   const value=$('#mmAddress').value.trim()
   if(!value)return toast('请输入收货点')
   rememberAddress(value)
   if(savedAddress()!==value)return toast('未能保存，请检查浏览器存储权限')
   panel.close()
   document.querySelector('.mmAddress strong').textContent=value
   toast('已更新收货点')
   break
  }
  case 'receipt':{
   const id=control.dataset.id
   const parts=billRows().filter(p=>mainNo(p)===id)
   if(!parts.length)return toast('请刷新后再试')
   if(orders().filter(p=>mainNo(p)===id&&p.status!=='已取消').length===parts.length)return detail(id)
   const body=parts.map(o=>o.lines.map(p=>{
    const n=p.actual??shippedQty(p)
    return `<div class="itemrow">${thumb(p)}<div>${foodTitle(p,o.supplier)}<small>${money(p.price)}/${esc(p.unit)} × ${n}${esc(p.unit)}</small></div><b>${money(lineAmount(p,n))}</b></div>`
   }).join('')).join('')
   modal('本月签收明细',`<b>订单号 ${esc(id)}</b><small>${esc(month)} · 仅显示当月已签收的商品</small>${body}<div class="apart total">签收金额<b>${money(sum(parts,'receivedTotal'))}</b></div>`,btn('查看完整订单','detail',id,'primary'))
   break
  }
 }
})
