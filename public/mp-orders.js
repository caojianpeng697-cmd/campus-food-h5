'use strict'
function mobileOrders(){
  const found=merchantList(), filtered=!!(filter||date||query.trim())
  const store=S.stores.find(s=>s.name===account)
  const cards=found.map(o=>{
    const photos=o.lines.slice(0,4).map(p=>`<img src="${esc(marketImage(p))}" alt="">`).join('')
    const summary=esc(o.lines.map(p=>p.name+' × '+p.qty+p.unit).join('、'))
    const amount=o.status==='已签收'?'签收':o.stage==='待校方确认'?'实收':o.lines.some(p=>p.weight!=null)?'实配':'预计'
    const cancelled=o.status==='已取消'
    return `<div class="myOrder mpOrder">
      <button type="button" class="orderLink" data-act="detail" data-id="${esc(o.id)}">
        <span class="mpBetween"><strong>订单号 ${esc(o.id)}</strong><b class="${cancelled?'mpMuted':'mpGreen'}">${esc(o.status)}</b></span>
        <span class="mpDate mpMuted">送货日期　${esc(o.date)}${o.stage==='待校方确认'?' · 等待校方处理':''}</span>
        <span class="mpPhotos">${photos}${o.lines.length===1?`<span>${summary}</span>`:o.lines.length>4?`<span class="mpMuted">+${o.lines.length-4}</span>`:''}</span>
        ${o.lines.length>1?`<span class="mpSummary">${summary}</span>`:''}
        <span class="mpBetween mpAmount"><span class="mpMuted">${amount}金额 <b>${money(o.receivedTotal??o.total)}</b></span><span class="mpOpen">查看详情</span></span>
      </button>
      <button type="button" class="repeatOrder" data-act="reorder" data-id="${esc(o.id)}">再来一单</button>
    </div>`
  }).join('')
  return `<div class="mpOrders">
    <div class="mpFilters">
      <div class="mpLocation mpMuted">${esc(store?.campus)} · ${esc(account)}</div>
      <div class="merchantTabs">${['',...merchantStates].map(t=>`<button type="button" data-act="filter" data-id="${t}" aria-pressed="${filter===t}">${t||'全部'}</button>`).join('')}</div>
      <div class="mpPicker">
        <label>${icon('search',17)}<input id="search" type="search" value="${esc(query)}" placeholder="订单号或品名" aria-label="订单号或品名"></label>
        <label class="mpWhen">${date?esc(date):'送货日期'}${icon('chevron-down',16)}<input id="date" type="date" value="${esc(date)}" aria-label="送货日期"></label>
        <button data-act="clear" type="button">重置</button>
      </div>
    </div>
    <div class="mpBetween mpHead"><span class="mpMuted">共 ${found.length} 笔订单</span><a href="#merchant/bills">${icon('receipt-text',18)}月结账单${icon('chevron-right',16)}</a></div>
    <div class="mpList">${cards||`<div class="mpEmpty">${icon('clipboard-list',50)}<h3>${filtered?'没有符合条件的订单':'暂时没有订单'}</h3><p class="mpMuted">${filtered?'换个条件看看，或重置所有筛选。':'提交采购后，可在这里查看配送进度。'}</p>${filtered?btn('重置筛选','clear','','btn'):btn('去采购','go','buy','primary')}</div>`}</div>
  </div>`
}
