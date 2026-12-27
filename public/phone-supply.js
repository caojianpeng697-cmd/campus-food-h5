'use strict'
function phoneSupply(){
 if(page==='pick')return `<div class="psPrep">${pickList()}</div>`
 const rows=supplierRows().filter(o=>
  (!filter||(filter==='今日'?cn(o.createdAt).startsWith(day())&&o.status!=='已取消':o.status===filter))&&
  (!date||o.date===date)&&orderMatches(o))
 const statuses=['',...(filter==='今日'?['今日']:[]),...states]
 return `<div class="psOrders">
  <div class="psTools">
   <div class="psTabs">${statuses.map(f=>`<button data-act="filter" data-id="${f}" aria-pressed="${filter===f}">${f||'全部'}</button>`).join('')}</div>
   ${search('搜索订单号、档口或食材')}
   <div class="psFilter">${campusSelect()}
    <label>${icon('calendar-days',16)}${date||'送货日期'}<input aria-label="送货日期" type="date" id="date" value="${date}"></label>
    ${btn('重置','clear','','link')}
   </div>
  </div>
  <div class="apart psCount"><span>共 ${rows.length} 单</span>${btn('备货汇总','toPrep','','link','list-checks')}</div>
  ${rows.map(phoneSupplyCard).join('')||`<div class="psEmpty">${empty('暂无符合条件的订单')}${filter||date||query||campusFilter?btn('查看全部订单','clear','','btn'):btn('刷新订单','sync','','btn')}</div>`}
 </div>`
}
function phoneSupplyCard(o){
 const needsWeight=o.status==='分拣中'&&!readyToShip(o)
 const action=needsWeight?'录实重':actionLabel(o)
 const moneyLabel=o.status==='已签收'?'签收':o.issue?'实收':o.lines.some(p=>p.weight!=null)?'实配':'预计'
 return `<div class="psCard">
  <button class="psOpen" data-act="detail" data-id="${esc(o.id)}">
   <span class="apart"><b>${esc(o.id)}</b>${pill(o.status)}</span>
   <span class="psPlace">${campusTag(o.campus)}<b>${esc(o.store)}</b></span>
   <small>${esc(o.date)} 送货 · ${cn(o.createdAt).slice(5)} 下单</small>
   <span class="psImages">${o.lines.slice(0,4).map(thumb).join('')}${o.lines.length>4?'+'+(o.lines.length-4):''}</span>
   <span class="psLines">${o.lines.map(p=>esc(p.name)+' × '+shippedQty(p)+esc(p.unit)).join('、')}</span>
  </button>
  <div class="apart psActions"><span>${o.lines.length} 种 · ${moneyLabel} <b>${money(orderValue(o))}</b></span>${btn(action||'查看详情','detail',o.id,action?'primary':'btn')}</div>
 </div>`
}
