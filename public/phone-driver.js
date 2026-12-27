'use strict'
const phoneDriverView=(()=>{
 const pic=(key,size=21)=>`<img src="/driver-icons/${key}.png" width="${size}" height="${size}" alt="">`
 const amount=o=>money(sum(o.lines,p=>lineAmount(p)))
 const items=o=>esc(o.lines.map(p=>p.name+' × '+shippedQty(p)+p.unit+(p.weight==null?'':'（原订'+p.qty+p.unit+'）')).join('、'))
 const status=o=>`<b class="${o.status==='待取货'?'pdOrange':'pdGreen'}">${esc(o.status)}</b>`
 const open=o=>`data-act="detail" data-id="${esc(o.id)}"`
 const heading=o=>`<small>${esc(o.campus)} · ${esc(o.id)} · 实配 ${amount(o)}</small>`
 const routeBtn=()=>`<button type="button" class="pdRow pdGreen" data-pd-route>${pic('route')}查看路线</button>`
 function dates(){
   return `<div class="pdDates pdRow"><label class="pdRow">${pic('calendar-days')}${esc(date)||'选择日期'}${pic('chevron-down',16)}<input aria-label="选择日期" id="date" type="date" value="${esc(date)}"></label>${[[day(),'今天'],['','全部日期']].map(([d,title])=>`<button data-pd-date="${d}" aria-pressed="${date===d}">${title}</button>`).join('')}</div>`
 }
 function placeholder(img,title,hint,action){
   return `<div class="pdPanel pdEmpty">${pic(img,43)}<h3>${title}</h3><small>${hint}</small>${action}</div>`
 }
 function tasks(rows){
   const all=orders().filter(o=>['待取货','配送中'].includes(o.status))
   const pool=all.filter(o=>(!date||date===o.date)&&matches(o.id,o.address,o.store))
   const other=date?all.filter(o=>date!==o.date).length:0
   const filtered=query||date||filter
   const batchButton=(name,s,type,cls)=>{
    const n=rows.filter(o=>o.status===s).length
    return `<button class="${cls}" data-act="batch" data-id="${type}" ${!n||offline?'disabled':''}>${name} (${n})</button>`
   }
   return `<div class="pdTabs pdRow">${['','待取货','配送中'].map(s=>`<button data-act="filter" data-id="${s}" aria-pressed="${s===filter}">${s||'全部'} ${pool.filter(o=>!s||o.status===s).length}</button>`).join('')}</div>
   <div class="pdBetween pdSummary"><small>当前任务 ${rows.length} 单</small>${routeBtn()}</div>
   ${rows.map(o=>`<button class="pdPanel task" ${open(o)}>
    <span class="pdBetween">${status(o)}<small>${esc(o.date)} · ${esc(o.id)}</small></span>
    <strong class="pdRow pdStop">${pic('map-pin')}${esc(o.address)}</strong>
    <small class="pdItems">${items(o)}</small>
    <span class="pdBetween pdActions"><small>${o.lines.length} 种 · 实配 ${amount(o)}</small>${o.status==='待取货'?'<span class="pdSecondary">核对取货</span>':'<span class="pdPrimary">送达打卡</span>'}</span></button>`).join('')||placeholder('package-check','暂无匹配任务',other?'其他日期还有 '+other+' 单待配送':filtered?'调整筛选条件查看其他任务':'供货商发货后，任务会在这里出现。',filtered?btn('查看全部任务','clear','','pdSecondary'):btn('刷新任务','sync','','pdSecondary'))}
   <div class="pdBatch pdRow">${batchButton('一键全取','待取货','pickupAll','pdSecondary')}${batchButton('一键全送达','配送中','deliverAll','pdPrimary')}</div>`
 }
 function route(rows){
  const rank=name=>({东:1,西:2,北:3})[name[0]]||4
  const groups=new Map()
  for(const o of rows){
    const place=(o.address||o.store).split(/[·•]/)[0].trim()||o.store
    if(!groups.has(o.date))groups.set(o.date,new Map())
    const dayStops=groups.get(o.date)
    if(!dayStops.has(place))dayStops.set(place,[])
    dayStops.get(place).push(o)
  }
  return `<div class="pdPanel pdIntro"><strong class="pdRow">${pic('route')}模拟配送顺序</strong><small>共 ${rows.length} 单，其中 ${rows.filter(o=>o.status==='待取货').length} 单待取货。按餐厅分站展示，实际行车请以校园道路为准。</small></div>`+
  ([...groups].map(([d,stations])=>`<div><div class="pdBetween pdHeading"><b>${esc(d)}</b><small>共 ${stations.size} 站</small></div>
   ${[...stations].sort(([a],[b])=>rank(a)-rank(b)||a.localeCompare(b,'zh',{numeric:true})).map(([name,list],i)=>`<div class="pdStation"><b>${i+1}</b><div class="pdPanel"><strong>${esc(name)}</strong>
    ${list.map(o=>`<button class="pdPair" ${open(o)}>${heading(o)}<span class="pdBetween"><b>${esc(o.address)}</b>${pic('chevron-right',16)}</span>
     <span class="pdRow">${status(o)}<small class="pdItems">${items(o)}</small></span></button>`).join('')}</div></div>`).join('')}</div>`).join('')||placeholder('map-pin','暂无待配送站点','',date?btn('查看全部日期','clear','','pdSecondary'):btn('返回配送任务','go','delivery','pdSecondary')))
 }
 function historyList(rows){
  return `<div class="pdHeading"><small>按实际送达时间排序 · 共 ${rows.length} 单</small></div>`+
   (rows.map(o=>`<button class="pdPanel" ${open(o)}><span class="pdBetween"><small>${cn(o.deliveredAt)} 送达</small>${status(o)}</span>
    <strong class="pdBetween pdStop">${esc(o.address)}${pic('chevron-right',16)}</strong>${heading(o)}
    <span class="pdBetween pdActions"><small>${esc(o.driver||S.driver.name)} · ${o.lines.length} 种食材</small>${o.proof?`<span class="pdRow pdGreen">${pic('camera',16)}查看凭证</span>`:''}</span></button>`).join('')||placeholder('history','暂无送达记录','',query||date?btn('重置筛选','clear','','pdSecondary'):''))
 }
 function renderList(){
  const d=S.driver,rows=driverRows(),task=page==='delivery'
  return `<div class="pdPage ${task?'pdTasks':''}">
   ${task?`<div class="pdBetween pdIdentity"><div><strong>${esc(d.supplier)}</strong><small>${esc(d.campus)} · ${esc(d.name)}</small></div>${pic('truck',30)}</div>`:`<div class="pdHeading pdRow pdGreen">${pic('truck')}${esc(d.campus)} · ${esc(d.supplier)} · ${esc(d.name)}</div>`}
   ${page==='route'?'':`<div class="pdRow pdSearch">${pic('search')}<input id="search" type="search" aria-label="搜索配送订单" placeholder="搜索订单号、档口或收货点" value="${esc(query)}"></div>`}
   ${dates()}${task?tasks(rows):page==='route'?route(rows):historyList(rows)}</div>`
 }
 function showDetail(id){
  const o=find(id)
  if(!o)return toast('当前身份没有此订单')
  const driving=o.status==='配送中',waiting=o.status==='待取货'
  const evidence=driving?`<textarea id="note" maxlength="100" placeholder="选填送达备注，例如已放到档口门口"></textarea><label class="pdRow pdCamera">${pic('camera')}添加照片（选填）<input type="file" id="photo" accept="image/*" capture="environment"></label><div id="pdPhoto"></div>`:
   `<p>${esc(o.deliveryNote)||'未填写备注'}</p>${picture(o.proof)||'<small>未添加送达照片</small>'}`
  modal('配送详情',`<div class="pdPage pdDetail">
   <div class="pdPanel pdStatus"><div class="pdBetween"><strong>${o.deliveredAt?'已送达':esc(o.status)}</strong>${esc(id)}</div>${o.deliveredAt?cn(o.deliveredAt)+' · '+esc(o.status):'计划 '+esc(o.date)+' 送达'} · ${esc(o.driver||S.driver.name)}</div>
   <div class="pdPanel"><strong class="pdRow">${pic('map-pin')}${esc(o.address)}</strong>${o.store===o.address?'':`<small>收货档口　${esc(o.store)}</small>`}
    <div class="pdBetween pdActions"><b class="pdRow">${pic('package-open')}${esc(o.campus)} · ${esc(o.supplier)}</b>${btn('打印配送单','oneSlip',id,'link')}</div>${o.note?`<p class="pdMemo">采购备注　${esc(o.note)}</p>`:''}</div>
   <div class="pdPanel"><div class="pdBetween"><strong>取货清单</strong><small>${o.lines.length} 种食材</small></div>
    ${o.lines.map(p=>`<div class="pdRow pdLine">${thumb(p)}<div><b>${esc(p.name)}</b><small>${esc(p.spec)} · ${money(p.price)}/${esc(p.unit)}</small><small>原订 ${p.qty}${esc(p.unit)}</small></div><div><b>实配 ${shippedQty(p)}${esc(p.unit)}</b><div class="pdGreen">${money(lineAmount(p))}</div></div></div>`).join('')}
    <div class="pdBetween pdActions"><b>实配金额</b><b>${amount(o)}</b></div></div>
   ${driving||o.deliveredAt?`<div class="pdPanel"><strong>${driving?'送达打卡':'送达记录'}</strong>${evidence}</div>`:''}</div>`,
    waiting||driving?routeBtn()+btn(waiting?'确认取货':'确认送达',waiting?'pickup':'deliver',id,'primary'):btn('返回配送任务','go','delivery','primary'))
  if(driving){
   const input=$('#photo'),box=$('#pdPhoto')
   input.onchange=()=>{
    box.innerHTML=''
    const file=input.files[0]
    if(!file)return
    if(file.size>15*1024*1024){input.value='';return toast('请选择 15 MB 以内的照片')}
    const img=new Image()
    img.onload=img.onerror=()=>URL.revokeObjectURL(img.src)
    img.src=URL.createObjectURL(file)
    img.className='proof'
    box.innerHTML='<button type="button" class="link">移除照片</button>'
    box.prepend(img)
    box.querySelector('button').onclick=()=>{input.value='';box.innerHTML=''}
   }
  }
 }
 document.addEventListener('click',e=>{
  if(!root.classList.contains('phoneDelivery')||sending)return
  const d=e.target.closest('[data-pd-date]')
  if(d){date=d.dataset.pdDate;render()}
  if(e.target.closest('[data-pd-route]')){
   panel.close()
   if(page==='route')return
   const old=date
   window.addEventListener('hashchange',()=>{if(page==='route'){date=old;render()}},{once:true})
   go('route')
  }
  if(e.target.matches('.pdDetail .proof'))e.target.classList.toggle('pdFull')
 })
 return {renderList,showDetail}
})()
function phoneDriver(){return phoneDriverView.renderList()}
function phoneDriverDetail(id){return phoneDriverView.showDetail(id)}
