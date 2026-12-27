'use strict'
const schoolTabs=[['home','首页','house'],['orders','订单','clipboard-list'],['issues','异常','circle-alert'],['quotes','调价记录','tags'],['more','更多','layout-grid']]
function phoneSchoolRender(){
 const title=page==='more'?'学校管理':pages[page][0]
 root.className='phoneOps phoneSchool'
 document.title=title+' · 校园食采'
 const active=schoolTabs.some(t=>t[0]===page)?page:'more'
 const dock=schoolTabs.map(([key,label,name])=>{
  const on=key===active
  const img=['house','clipboard-list','layout-grid'].includes(name)?mpIcon(name+(on?'-on':''),24):icon(name,23)
  return `<a href="#school/${key}" ${on?'aria-current="page"':''}>${img}${label}${key==='issues'&&pending().length?`<b>${pending().length}</b>`:''}</a>`
 }).join('')
 root.innerHTML=`<div class="opsTop"><button data-act="logout">退出</button><strong>${title}</strong><button data-act="sync" aria-label="同步数据">${icon('refresh-cw',18)}</button></div>
 <div class="live opsLive ${offline?'off':''}">服务断开</div>
 <div id="content">${phoneSchoolContent()}</div><div class="mpDock" role="navigation">${dock}</div>`
}
function phoneSchoolContent(){
 switch(page){
  case 'home':return schoolOverview()
  case 'accounts':return accountManagement()
  case 'quotes':return priceHistory()
  case 'more':return `<div class="scGroup">${['accounts','bills','stores','vendors'].map(k=>`<a href="#school/${k}">${icon(pages[k][1],22)}${pages[k][0]}${icon('chevron-right',16)}</a>`).join('')}
   <button data-act="configure">${icon('clock-3',22)}设置截单时间<span>每日 ${esc(S.cutoff)}</span>${icon('chevron-right',16)}</button></div>`
  case 'stores':case 'vendors':return schoolPartners()
  default:return schoolRecords()
 }
}
function schoolOverview(){
 const all=orders(),today=all.filter(o=>cn(o.createdAt).startsWith(day())&&o.status!=='已取消')
 const waiting=pending(),driving=all.filter(o=>o.status==='配送中')
 const line=Array.from({length:7},(_,i)=>{
  const d=day(i-6)
  return {d:d.slice(5).replace('-','/'),v:sum(all.filter(o=>cn(o.createdAt).startsWith(d)&&o.status!=='已取消'),'total')}
 })
 return `<div class="scPanel scSummary">
 <div class="apart">今日预计采购额<span>${day()}</span></div>
 <strong>${money(sum(today,'total'))}</strong>
 <div class="metrics">${[['有效订单',today.length,'orders','今日'],['配送中',driving.length,'orders','配送中'],['待处理异常',waiting.length,'issues','待校方确认']].map(([title,n,key,status])=>`<button data-act="go" data-id="${key}" data-filter="${status}"><b>${n}</b>${title}</button>`).join('')}</div></div>
 <button class="scDeadline" data-act="configure">${icon('clock-3',18)}每日 ${esc(S.cutoff)} 截单 · 最早 ${esc(S.earliestDate.slice(5).replace('-','月'))}日配送${icon('chevron-right',16)}</button>
 <div class="scQuick">${['bills','quotes','stores','vendors','accounts'].map(k=>`<a href="#school/${k}">${icon(pages[k][1],23)}${k==='quotes'?'调价记录':pages[k][0]}</a>`).join('')}</div>
 ${waiting.length?`<div class="apart scTitle"><b>待处理异常</b><a href="#school/issues">查看全部 ›</a></div>${waiting.slice(0,3).map(schoolCard).join('')}`:''}
 <div class="scPanel"><div class="apart"><b>采购金额趋势</b><small>近 7 天 · 元</small></div>${chart(line)}</div>
 <div class="apart scTitle"><b>最近订单</b><a href="#school/orders">全部订单 ›</a></div>
 ${all.slice(0,6).map(schoolCard).join('')||empty('暂无采购订单')}`
}
function schoolCard(o){
 const billed=page==='bills'
 return `<button class="scPanel scCard" data-act="detail" data-id="${esc(o.id)}">
 <span class="apart"><b>${esc(o.id)}</b>${pill(o.status)}</span>
 ${mainNo(o)!==o.id?`<small>主单 ${esc(mainNo(o))}</small>`:''}
 <span class="scPlace">${campusTag(o.campus)} ${esc(o.store)}</span>
 <small>${esc(o.supplier)} · ${billed?cn(o.receivedAt)+' 签收':esc(o.date)+' 配送'}</small>
 <small>${billed?'预计 '+money(o.total):cn(o.createdAt)+' 下单'} · ${esc(o.lines[0]?.name)}等 ${o.lines.length} 种食材</small>
 ${o.issue?`<span class="scWarning">${esc(o.issue.type)}　${esc(o.issue.note)}</span>`:''}
 <span class="apart scFoot"><b>${money(orderValue(o))}</b><span>${actionLabel(o)||'查看明细'} ›</span></span></button>`
}
function schoolRecords(){
 const billed=page==='bills',issue=page==='issues'
 const rows=billed?billRows():supplierRows().filter(o=>(!issue||o.issue||o.rejectNote||o.lastRejected)&&
  (!filter||(filter==='今日'?cn(o.createdAt).startsWith(day())&&o.status!=='已取消':filter===o.status))&&
  (!vendorFilter||o.supplier===vendorFilter)&&(!date||o.date===date)&&orderMatches(o))
 const choices=issue?['','待校方确认','已签收','待签收']:['',...(filter==='今日'?['今日']:[]),...states]
 return `<div class="scTools">
 ${billed?`<div class="apart"><input type="month" id="month" value="${esc(month)}" aria-label="签收月份">${btn('导出明细','export','','link','download')}</div>`:`<div class="scTabs ${issue?'scIssues':''}">${choices.map(f=>btn(f||'全部','filter',f,f===filter?'on':'')).join('')}</div>`}
 ${search()}<div class="scRow">${campusSelect()}${select('vendorFilter',['',...S.vendors.map(v=>v.name)],vendorFilter,'全部供货商')}${billed?btn('重置','clear','','link'):''}</div>
 ${billed?'':`<div class="scRow"><label>送货日期<input type="date" id="date" value="${esc(date)}"></label>${btn('重置','clear','','link')}</div>`}</div>
 ${billed?`<div class="scPanel scSummary">${esc(month)} 签收总额<strong>${money(sum(rows,'receivedTotal'))}</strong>
 ${[...new Set(rows.map(o=>o.supplier))].map(n=>`<div class="apart"><span>${esc(n)}</span><b>${money(sum(rows.filter(o=>o.supplier===n),'receivedTotal'))}</b></div>`).join('')}</div>`:''}
 <small>共 ${rows.length} 笔${billed?'签收':''}订单</small>
 ${rows.map(schoolCard).join('')||empty('暂无符合条件的订单')}`
}
function schoolPartners(){
 const store=page==='stores'
 return `<div class="scTools"><div class="scRow">${search('输入名称查找')}${btn('重置','clear','','link')}</div></div>${S[page].filter(x=>matches(x.name)).map(x=>{
 const list=orders().filter(o=>o[store?'store':'supplier']===x.name)
 return `<div class="scPanel"><div class="apart"><b>${store?campusTag(x.campus)+' ':''}${esc(x.name)}</b>${pill(x.active?'正常':'停用')}</div>
 <div class="apart scFoot"><div>共 ${list.length} 笔订单<small>本月签收 ${money(sum(list.filter(o=>o.status==='已签收'&&cn(o.receivedAt).startsWith(day().slice(0,7))),'receivedTotal'))}</small></div>
 ${btn(x.active?'停用':'启用','toggle',x.name,'btn')}</div></div>`
 }).join('')||empty('未找到匹配的记录')}`
}