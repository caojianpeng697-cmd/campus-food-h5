'use strict'

function phonePrice(){
 if(page==='goods')return '<div class="ppGoods">'+priceForm()+'</div>'
 const rows=billRows(),stores=new Map()
 for(const row of rows){
  if(!stores.has(row.store))stores.set(row.store,[])
  stores.get(row.store).push(row)
 }
 const totals=[...stores].map(([name,items])=>`<div class="apart"><span>${esc(name)}</span><b>${money(sum(items,'receivedTotal'))}</b></div>`).join('')
 const receipts=rows.map(o=>`<button class="ppReceipt" data-act="detail" data-id="${esc(o.id)}">
   <span class="apart"><b>${campusTag(o.campus)} ${esc(o.store)}</b>${icon('chevron-right',18)}</span>
   <small>订单号 ${esc(o.id)}</small>
   <small>${cn(o.receivedAt)} 签收 · ${o.lines.length} 种食材</small>
   <span class="apart ppAmount"><small>预计 ${money(o.total)}</small><b>签收 ${money(o.receivedTotal)}</b></span>
  </button>`).join('')
 return `<div class="ppBills">
   <div class="tools ppFilters">
    <input type="month" id="month" aria-label="签收月份" value="${esc(month)}">${btn('导出明细','export','','link','download')}
    ${search('搜索档口、订单号或食材')}${campusSelect()}${btn('重置','clear','','link')}
   </div>
   <div class="billTotal"><div>${esc(month)} 签收总额<strong>${money(sum(rows,'receivedTotal'))}</strong><small>${rows.length} 笔已签收订单 · 按月线下结算</small></div></div>
   ${totals?'<div class="ppTotals">'+totals+'</div>':''}
   <h2>签收明细</h2>${receipts||empty('当前月份无匹配的签收订单')}
  </div>`
}
