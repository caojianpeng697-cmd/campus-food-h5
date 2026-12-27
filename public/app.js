'use strict'
const $=s=>document.querySelector(s)
const root=$('#root'), panel=$('#panel')
const esc=v=>String(v??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]))
const icon=(name,size=19)=>`<svg width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none">${ICONS[name]||''}</svg>`
const cn=(t=Date.now())=>new Date(+t+28800000).toISOString().slice(0,16).replace('T',' ')
const day=(n=0)=>cn(Date.now()+n*86400000).slice(0,10)
const fmt=n=>(+n).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
const money=n=>'¥'+fmt(n)
const sum=(rows,k)=>rows.reduce((s,o)=>s+Math.round((typeof k==='function'?k(o):o[k])*100),0)/100
const roles={school:['学校管理端','school'],supplier:['供货商端','store'],delivery:['配送端','truck'],merchant:['商户采购端','shopping-basket']}
const pages={
 home:['采购总览','layout-dashboard'],orders:['订单管理','clipboard-list'],issues:['异常处理','circle-alert'],quotes:['价格变动记录','tags'],bills:['月结对账','receipt-text'],stores:['档口管理','chef-hat'],vendors:['供货商管理','warehouse'],accounts:['账号管理','users'],
 tasks:['供货工作台','layout-dashboard'],goods:['商品调价','package'],pick:['备货汇总','list-checks'],
 delivery:['配送任务','truck'],route:['配送路线','route'],history:['送达记录','history'],
 buy:['选购食材','shopping-basket'],cart:['购物车','shopping-cart']
}
const menus={school:['home','orders','issues','quotes','bills','stores','vendors','accounts'],supplier:['tasks','orders','pick','goods','bills'],delivery:['delivery','route','history'],merchant:['buy','cart','orders','bills']}
const states=['待接单','分拣中','待取货','配送中','待签收','待校方确认','已签收','已取消']
const colors=['#098863','#3685d8','#e6a13b','#8266c8','#4c8b83']
let S,role,page,filter='',query='',date='',vendorFilter='',account='',month=day().slice(0,7),cart={},sending=false,token='',offline=false,locked=false
let scopeVersion=0
let toastTimer
function toast(t){const el=$('#toast');(panel.open?panel:document.body).appendChild(el);el.textContent=t;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600)}
const btn=(txt,act,id='',cls='btn',i='')=>`<button type="button" aria-label="${esc(txt||({more:'加购',fewer:'减少',add:'增加',sub:'减少',close:'关闭'})[act]||act)}" class="${cls}" data-act="${act}" data-id="${esc(id)}">${i?icon(i,17):''}${esc(txt)}</button>`
const pill=t=>`<span class="pill ${['已签收','已通过','正常','已上架'].includes(t)?'good':['待接单','待审核','待取货','待配送','待签收'].includes(t)?'warn':['待校方确认','已驳回','停用'].includes(t)?'bad':['分拣中','配送中'].includes(t)?'blue':''}">${esc(t)}</span>`
const empty=t=>`<div class="empty">${icon('inbox',34)}<div>${esc(t)}</div></div>`
const select=(id,items,v,txt='')=>`<select id="${id}" aria-label="${txt||id}">${items.map(x=>`<option ${v===x?'selected':''} value="${esc(x)}">${esc(x)||txt}</option>`).join('')}</select>`
const avatar=(name,i)=>`<span class="avatar" style="--color:${colors[i%colors.length]}">${esc(name[0])}</span>`
function go(p,fil=''){if(page===p){navigate(fil);return} location.hash=role+'/'+p+(fil?'?'+encodeURIComponent(fil):'')}
function navigate(f){
 root.className='';resetFavFilter()
 campusFilter='';category='';onlyMultiple=false;visibleCount=36
 const [hash,fl]=location.hash.slice(1).split('?')
 const [r,p]=hash.split('/')
 role=loginUser.role
 page=menus[role].includes(p)||schoolPhone()&&p==='more'||isMobileShop()&&Object.hasOwn(mpTitles,p)?p:menus[role][0]
 account=['supplier','merchant'].includes(role)?loginUser.account:''
 loadCart();root.classList.remove('open');filter=f||decodeURIComponent(fl||'');query='';date='';vendorFilter=''
 if(page==='vendor')vendorFilter=filter
 if(role==='supplier'&&['pick','orders'].includes(page)&&filter.startsWith('[')){
  const raw=filter
  filter=''
  try{
   const vals=JSON.parse(raw)
   if(/^\d{4}-\d{2}-\d{2}$/.test(vals[0])&&['','西校区','东校区'].includes(vals[1])){date=vals[0];campusFilter=vals[1]
    if(page==='orders'&&states.includes(vals[2]))filter=vals[2]
   }
  }catch{}
 }
 panel.close();render();window.scrollTo(0,0);mpRestore()
}
window.addEventListener('hashchange',()=>{
 if(!loginUser)return
 enforceHome()
 if(S)navigate()
})
mpScreen.addEventListener('change',()=>{
 if(S&&role==='school'){
   if(page==='more'&&!schoolPhone())go('home')
   else navigate()
 }
})
function orders(){
 return S.orders.filter(o=>role==='delivery'?o.supplier===S.driver.supplier:role==='supplier'?o.supplier===account:role==='merchant'?o.store===account:true)
}
const pending=()=>S.orders.filter(o=>o.status==='待校方确认')

const product=id=>S.products.find(p=>p.id===id)
const find=id=>orders().find(o=>o.id===id)
const thumb=p=>`<img class="thumb" src="${esc(marketImage(p))}" alt="${esc(p.name)}">`
const bands={school:{0:'采购管理',4:'结算与资料'},supplier:{0:'日常供货',3:'商品与结算'},delivery:{0:'配送管理'},merchant:{0:'档口采购'}}
function nav(){
 const counts=role==='delivery'?{}:{issues:pending().length,cart:Object.keys(cart).length}
 return menus[role].map((k,i)=>`${bands[role][i]?`<h5>${bands[role][i]}</h5>`:''}<a class="${k===page?'active':''}" href="#${role}/${k}">${icon(pages[k][1],20)}<span>${pageName(k)}</span>${counts[k]?`<b>${counts[k]}</b>`:''}</a>`).join('')
}
const pageName=k=>role==='merchant'&&k==='orders'?'我的订单':pages[k][0]
function render(){
 if(!S)return
 if(schoolPhone())return phoneSchoolRender()
 if(phoneOpsActive())return phoneOpsRender()
 if(isMobileShop())return mobileRender()
 document.title=pageName(page)+' · '+roles[role][0]+' | 校园食采'
 const persona={school:'后勤管理处',supplier:account,delivery:S.driver?.name,merchant:account}[role]
 root.innerHTML=`<aside><div class="brand"><span>${icon('sprout',27)}</span>校园食采</div><nav>${nav()}</nav><div class="identity">${avatar(persona,0)}<div><strong>${esc(persona)}</strong><small>${esc(S.driver?.supplier||roles[role][0])}</small></div></div></aside>
 <main><header><div class="flex"><button class="mobileMenu bare" data-act="menu" aria-label="展开菜单">${icon('menu',23)}</button><span class="crumb">${icon(roles[role][1])} ${roles[role][0]} ${icon('chevron-right',15)}</span><strong class="breadTitle">${pageName(page)}</strong><strong class="mobileRole">${roles[role][0]}</strong></div>
 <div class="flex"><span class="live ${offline?'off':''}">${offline?'服务断开':'已连接'}</span><button class="bare sync" title="同步数据" data-act="sync">${icon('refresh-cw',17)}</button><button class="btn" data-act="logout">退出登录</button></div></header>
 <div class="veil" data-act="menu"></div><article><div class="heading"><h1>${pageName(page)}</h1>
 <div class="controls">${S.driver?campusTag(S.driver.campus):role==='merchant'?campusTag(S.stores[0].campus)+storeSwitch():''}
 ${page==='bills'?`<input aria-label="账单月份" type="month" id="month" value="${month}">${btn('导出明细','export','','primary','download')}`:!account&&!S.driver?`<span class="stamp">${icon('calendar-days',17)} ${day().replace('-',' 年 ').replace('-',' 月 ')} 日</span>`:''}</div></div>
 <section id="content">${content()}</section>
 <footer>校园食采${S.driver?'':'　学校按月线下结算'}</footer></article></main>${dock()}`
}
function content(){
 if(schoolPhone())return phoneSchoolContent()
 if(phoneOpsActive())return phoneOpsContent()
 if(isMobileShop())return mobileContent()
 switch(page){
 case 'accounts':return accountManagement()
 case 'home':return orderingInfo()+dashboard()
 case 'tasks':return orderingInfo()+prepBar()+box('',`<div class="apart" style="padding:14px"><div><b>商品调价</b><small>支持批量修改，保存即生效</small></div>${btn('去改价','go','goods','primary','tags')}</div>`)+dashboard()
 case 'orders':case 'issues':return orderView()
 case 'stores':case 'vendors':return partners()
 case 'quotes':return priceHistory()
 case 'goods':return priceForm()
 case 'pick':return pickList()
 case 'bills':return bills()
 case 'delivery':case 'history':case 'route':return delivery()
 case 'buy':case 'cart':return orderingInfo()+shopView()
 }
}
const box=(title,body,action='')=>`<div class="box">${title?`<div class="boxhead"><h2>${title}</h2>${action}</div>`:''}${body}</div>`
function dashboard(){
 const all=role==='supplier'?supplierRows():orders(), supply=role==='supplier'
 const today=all.filter(o=>cn(o.createdAt).startsWith(day())&&o.status!=='已取消')
 const monthRows=all.filter(o=>o.status==='已签收'&&cn(o.receivedAt).startsWith(day().slice(0,7)))
 const count=s=>all.filter(o=>o.status===s).length
 const metrics=supply?[
 ['待接订单',count('待接单'),'clipboard-list','orders','待接单'],['正在分拣',count('分拣中'),'package','orders','分拣中'],['等待取货',count('待取货'),'truck','orders','待取货'],['本月签收金额',money(sum(monthRows,'receivedTotal')),'wallet','bills','']]:
 [['今日预计采购额',money(sum(today,'total')),'wallet','orders','今日'],['今日有效订单',today.length,'clipboard-list','orders','今日'],['配送中订单',count('配送中'),'truck','orders','配送中'],['待处理异常',pending().length,'circle-alert','issues','待校方确认']]
 const line=Array.from({length:7},(_,i)=>{let d=day(i-6);return {d:d.slice(5).replace('-','/'),v:sum(all.filter(o=>cn(o.createdAt).startsWith(d)&&o.status!=='已取消'),'total')}})
 const queue=supply?all.filter(o=>['待接单','分拣中'].includes(o.status)).map(o=>[o.store,o.status+' · '+o.lines.length+' 种食材',o.status==='待接单'?'package':'list-checks',o.id,'detail']):
 pending().map(o=>[o.store,o.issue.type+' · '+o.supplier,'circle-alert',o.id,'detail'])
 return `<div class="metrics">${metrics.map(([label,n,ic,p,f],i)=>`<button data-act="go" data-id="${p}" data-filter="${f}" class="metric" style="--color:${['#008761','#3876cb','#8261c8','#dc6b2e'][i]}"><span>${label}<strong>${n}</strong></span><i>${icon(ic,24)}</i></button>`).join('')}</div>
 <div class="dash">${box(supply?'订货金额趋势':'采购金额趋势',chart(line),'<span class="sub">最近 7 天 · 元</span>')}
 ${box('待办事项 <em>'+queue.length+'</em>',queue.length?`<div class="queue">${queue.map(([n,s,ic,id,act])=>`<button data-act="${act}" data-id="${id}"><i class="${ic==='circle-alert'?'warm':''}">${icon(ic)}</i><div><strong>${esc(n)}</strong><small>${esc(s)}</small></div>${icon('chevron-right',16)}</button>`).join('')}</div>`:empty('待办已全部处理'))}</div>
 ${box('最近订单',orderTable(all.slice(0,6)),btn('全部订单','go','orders','link','arrow-right'))}`
}
function chart(line){
 const ceiling=Math.max(1,...line.map(p=>p.v)),scale=10**Math.floor(Math.log10(ceiling/4)),step=Math.ceil(ceiling/4/scale)*scale
 const pts=line.map((p,i)=>[i*100,165-155*p.v/(4*step)])
 const path=pts.map(([x,y],i)=>i?'C'+(x-56)+' '+pts[i-1][1]+' '+(x-44)+' '+y+' '+x+' '+y:'M0 '+y).join(' ')
 return `<div class="chart"><div class="plot"><svg viewBox="0 0 600 170" preserveAspectRatio="none"><defs><linearGradient id="wash" x2="0" y2="1"><stop offset="0%" stop-color="#07ab78" stop-opacity=".23"/><stop offset="100%" stop-color="#07ab78" stop-opacity=".01"/></linearGradient></defs><path fill="url(#wash)" d="${path} L600 165 L0 165Z"/><path fill="none" stroke="#078862" stroke-width="3" vector-effect="non-scaling-stroke" d="${path}"/></svg>
 ${[0,1,2,3,4].map(i=>`<div class="gridline" style="bottom:${(5+i*155/4)/1.7}%"><span>${Number((i*step).toFixed(2)).toLocaleString()}</span></div>`).join('')}
 ${pts.map(([x,y],i)=>`<span tabindex="0" class="dot" style="top:${y/1.7}%;left:${x/6}%"><b>${money(line[i].v)}</b></span><span class="tick" style="left:${x/6}%">${line[i].d}</span>`).join('')}</div></div>`
}
function table(labels,body){
 if(!body)return empty('未找到匹配的记录')
 body=body.replace(/<tr>(.*?)<\/tr>/gs,(r,cells)=>{let n=0;return '<tr>'+cells.replace(/<td>/g,()=>{const l=labels[n++];return /金额|时间|原价|申请价|订单总数|送货日期|总需求/.test(l)?'<td data-label="'+l+'">':'<td>'})+'</tr>'})
 return `<div class="scroll"><table><thead><tr>${labels.map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`}
const mainNo=o=>o.orderNo||o.id
const merchantStates=['待接单','待配送','待签收','已签收','已取消']
function groupedOrders(rows){
 const groups=new Map()
 for(const o of rows){
   const key=mainNo(o)
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(o)
 }
 return Array.from(groups,([id,parts])=>{
   const active=parts.filter(o=>o.status!=='已取消')
   const shown=active.length?active:parts
   const states=new Set(shown.map(o=>o.status))
   const stage=['待接单','分拣中','待取货','配送中','待校方确认','待签收','已签收','已取消'].find(t=>states.has(t))
   const status=({分拣中:'待配送',待取货:'待配送',配送中:'待签收',待校方确认:'待签收'})[stage]||stage
   const lines=shown.flatMap(o=>o.lines)
   return {id,parts,active,status,stage,lines,campus:parts[0].campus,date:parts[0].date,address:parts[0].address,
     receivedAt:Math.max(...shown.map(o=>o.receivedAt||0)),receivedTotal:status==='已签收'?sum(active,'receivedTotal'):null,
     total:sum(active,orderValue),updated:Math.max(...parts.map(o=>o.updatedAt||o.createdAt))}
 })
}
function merchantList(){
 return groupedOrders(orders()).filter(g=>(!date||date===g.date)&&
  (!filter||g.status===filter)&&
  matches(g.id,...g.lines.map(p=>p.name))).sort((a,b)=>b.updated-a.updated)
}
function foodTitle(p,supplier){
 const extra=p.spec&&p.spec!=='1'+p.unit+'/'+p.unit?p.spec:''
 return `<div class="foodTitle"><b>${esc(p.name)}</b><span>${esc(supplier||p.supplier)}</span></div>${extra?`<small>${esc(extra)}</small>`:''}`
}
function merchantDetail(id){
 const g=groupedOrders(orders()).find(x=>x.id===id)
 if(!g)return toast('未找到该订单')
 const editable=g.active.filter(o=>o.editable)
 const shown=g.active.length?g.active:g.parts
 const lines=shown.flatMap(o=>o.lines.map(p=>({...p,supplier:o.supplier,canEdit:o.editable,got:o.issue?.actual[p.id]??p.actual})))
 const notes=[...new Set(shown.flatMap(o=>(o.note||'').split('\n')).filter(Boolean))]
 const evidence=[...new Set(shown.map(o=>o.proof).filter(Boolean))]
 const issues=[...new Set(shown.flatMap(o=>[o.rejectNote?'退回原因　'+o.rejectNote:'',o.issue?o.issue.type+'　'+o.issue.note:'']).filter(Boolean))]
 let foot=''
 if(editable.length){
  if(editable.length===g.active.length)foot+=btn('取消订单','cancelGroup',id,'btn')

 }
 if(g.stage==='待签收')foot=btn('登记异常','issueGroup',id,'btn')+btn('整单签收','signGroup',id,'primary')
 foot+=btn('再来一单','reorder',id,foot?'btn':'primary')
 const body=lines.map(p=>p.canEdit?directLine(p):`<div class="itemrow">${thumb(p)}<div>${foodTitle(p)}
 <small>${money(p.price)}/${esc(p.unit)} × ${p.qty}${esc(p.unit)}</small>${p.weight!=null?`<small class="green">实配 ${p.weight}${esc(p.unit)}</small>`:''}</div>
 <div><b>${money(lineAmount(p,p.got??shippedQty(p)))}</b>${p.got!=null?`<small>实收 ${p.got}${esc(p.unit)}</small>`:editable.length&&!p.canEdit?'<small>不可修改</small>':''}</div></div>`).join('')
 const arrived=Math.max(...shown.map(o=>o.deliveredAt||0))
 modal('订单详情',`<div class="apart"><b>订单号 ${esc(id)}</b>${pill(g.status)}</div>
 <dl class="foodMeta"><dt>收货点</dt><dd>${campusTag(g.campus)} ${esc(g.address)}</dd><dt>送货日期</dt><dd>${esc(g.date)}</dd>
 ${notes.length?`<dt>采购备注</dt><dd>${notes.map(esc).join('<br>')}</dd>`:''}
 ${arrived&&shown.every(o=>o.deliveredAt)?`<dt>送达时间</dt><dd>${cn(arrived)}</dd>`:''}
 ${g.status==='已签收'?`<dt>签收时间</dt><dd>${cn(g.receivedAt)}</dd>`:''}</dl>
 ${g.stage==='配送中'?'<small>司机已取货，全部送达后可签收。</small>':g.stage==='待校方确认'?'<small>到货异常已提交，等待校方处理。</small>':''}
 <div class="apart"><h3>食材清单</h3><small id="saveInfo" role="status"></small></div><div id="quickLines">${body}</div>
 <div class="apart total">${g.status==='已签收'?'签收总额':g.stage==='待校方确认'?'按实收核算':'订单合计'}<b id="quickTotal">${money(g.total)}</b></div>
 ${g.status==='待接单'&&!editable.length?'<small>已截单，不能修改或取消。</small>':''}
 ${issues.map(t=>`<div class="notice">${esc(t)}</div>`).join('')}
 ${[...new Set(shown.flatMap(o=>o.issue?.photos||[]))].map(picture).join('')}
 ${evidence.length?'<h3>送达凭证</h3>'+evidence.map(picture).join(''):''}`,foot)
 if(editable.length)attachDirectEdit(g)
}
function mergeHint(){
 const el=$('#mergeHint')
 if(!el)return
 const pending=orders().find(o=>o.editable&&o.address===$('#address').value.trim()&&o.date===$('#arrival').value)
 el.textContent=pending?'默认追加到订单 '+mainNo(pending)+'，已接单的商品保持不变。':'本次采购统一配送，到货后整单签收。'
}
function merchantOrders(list,billed=false){
 if(!list.length)return empty(billed?'当前月份无匹配的签收订单':'暂无符合条件的订单')
 return `<div class="myOrders">${list.map(o=>{
   const p=o.lines[0]
   const when=billed?'签收 '+cn(o.receivedAt):'送货 '+o.date
   return `<div class="myOrder"><button type="button" class="orderLink" data-act="detail" data-id="${esc(o.id)}">
   <span class="apart"><strong>订单号 ${esc(o.id)}</strong>${pill(o.status)}</span>
   <span class="flex"><img class="thumb" src="${esc(marketImage(p))}" alt=""><span>${esc(p.name)}${o.lines.length>1?' 等 '+o.lines.length+' 项':' × '+p.qty+esc(p.unit)}<small>${esc(o.campus)} · ${when}</small></span></span>
   <span class="apart"><span>${o.receivedTotal!=null?'签收':'预计'}金额 <b>${money(o.receivedTotal??o.total)}</b></span><span class="green flex">${actionLabel(o)||'查看详情'}${icon('chevron-right',16)}</span></span></button>
 ${btn('再来一单','reorder',o.id,'btn repeatOrder')}</div>`
 }).join('')}</div>`
}
function orderMatches(o){
 const names=o.lines.map(p=>p.name)
 return role==='merchant'?matches(o.id,...names):matches(o.id,mainNo(o),o.supplier,o.store,...names)
}
function orderTable(list){
 if(role==='merchant')return merchantOrders(list)
 if(!list.length)return empty('暂无符合条件的订单')
 return table(['订单编号',role==='supplier'?'档口':'采购档口 / 供货商','食材明细','送货日期','金额（元）','状态','操作'],list.map(o=>`<tr>
 <td><button class="orderNo" data-act="detail" data-id="${o.id}">${o.id}</button>${mainNo(o)!==o.id?`<small>主单 ${esc(mainNo(o))}</small>`:''}<small>${cn(o.createdAt).slice(5)}</small></td>
 <td>${campusTag(o.campus)} ${esc(o.store)}${role==='supplier'?'':`<small>${esc(o.supplier)}</small>`}</td>
 <td><div class="flex">${thumb(o.lines[0])}<span>${esc(o.lines[0].name)}${o.lines.length>1?' 等 '+o.lines.length+' 种':' × '+o.lines[0].qty+o.lines[0].unit}</span></div></td>
 <td>${o.date}</td><td><strong>${fmt(orderValue(o))}</strong>${o.status==='已签收'?'<small>已签收</small>':''}</td><td>${pill(o.status)}</td>
 <td>${btn(actionLabel(o)||'查看','detail',o.id,'link')}</td></tr>`).join(''))
}
function actionLabel(o){
 if(role==='school'&&o.status==='待校方确认')return '审核'
 if(role==='supplier')return ({待接单:'接单',分拣中:'发货'})[o.status]
 if(role==='merchant'&&o.stage==='待签收')return '验收'
}
const search=(hint='搜索订单号、档口、供货商或食材')=>`<label class="search">${icon('search',18)}<input id="search" type="search" value="${esc(query)}" placeholder="${hint}" aria-label="${hint}"></label>`
const matches=(...xs)=>xs.join(' ').toLowerCase().includes(query.toLowerCase().trim())
const tabs=items=>`<div class="tabs${role==='merchant'&&page==='orders'?' merchantTabs':''}">${items.map(f=>btn(f||'全部','filter',f,f===filter?'on':'')).join('')}</div>`
function orderView(){
 const issue=page==='issues'
 const list=role==='merchant'?merchantList():supplierRows().filter(o=>(!issue||o.issue||o.rejectNote||o.lastRejected)&&(!filter||(filter==='今日'?cn(o.createdAt).startsWith(day())&&o.status!=='已取消':filter===o.status))&&(!vendorFilter||o.supplier===vendorFilter)&&(!date||o.date===date)&&orderMatches(o))
 return box('',`<div class="tools">${role==='merchant'?'':campusSelect()}${search(role==='merchant'?'搜索订单号或食材':undefined)}${role==='school'?select('vendorFilter',['',...S.vendors.map(v=>v.name)],vendorFilter,'全部供货商'):''}<label>送货日期 <input id="date" type="date" value="${date}"></label>${btn('重置','clear','','link')}</div>${tabs(role==='merchant'?['',...merchantStates]:issue?['','待校方确认','已签收','待签收']:['',...(filter==='今日'?['今日']:[]),...states])}${orderTable(list)}`)
}
function partners(){
 const store=page==='stores'
 return box('',`<div class="tools">${search('输入名称查找')}${btn('重置','clear','','link')}</div>`+table([store?'采购档口':'供货商','订单总数','本月签收（元）','状态','操作'],S[page].map((x,i)=>{
 if(!matches(x.name))return ''
 const rows=orders().filter(o=>o[store?'store':'supplier']===x.name)
 return `<tr><td><div class="flex">${avatar(x.name,i)}${store?campusTag(x.campus):''}${esc(x.name)}</div></td><td>${rows.length}</td><td>${fmt(sum(rows.filter(o=>o.status==='已签收'&&cn(o.receivedAt).startsWith(day().slice(0,7))),'receivedTotal'))}</td><td>${pill(x.active?'正常':'停用')}</td><td>${btn(x.active?'停用':'启用','toggle',x.name,'link')}</td></tr>`
 }).join('')))
}
function billRows(){
 if(role==='merchant')return groupedOrders(orders().filter(o=>o.status==='已签收'&&cn(o.receivedAt).startsWith(month))).filter(g=>matches(g.id,...g.lines.map(p=>p.name))).sort((a,b)=>b.receivedAt-a.receivedAt).flatMap(g=>g.parts)
 return supplierRows().filter(o=>o.status==='已签收'&&cn(o.receivedAt).startsWith(month)&&(!vendorFilter||o.supplier===vendorFilter)&&orderMatches(o)).sort((a,b)=>b.receivedAt-a.receivedAt)}
function bills(){
 const list=billRows()
 if(role==='merchant')return box('',`<div class="tools">${search('搜索订单号或食材')}${btn('重置','clear','','link')}</div><div class="billTotal"><div>${month} 签收总额<strong>${money(sum(list,'receivedTotal'))}</strong><small>${groupedOrders(list).length} 笔订单</small></div></div>`)+merchantOrders(groupedOrders(list),true)
 const key=role==='supplier'?'store':'supplier'
 const names=[...new Set(list.map(o=>o[key]))]
 return box('',`<div class="tools">${campusSelect()}${search('搜索档口、供货商或订单号')}${role==='school'?select('vendorFilter',['',...S.vendors.map(v=>v.name)],vendorFilter,'全部供货商'):''}${btn('重置','clear','','link')}</div>
 <div class="billTotal"><div>${month} 签收总额<strong>${money(sum(list,'receivedTotal'))}</strong><small>${list.length} 笔已签收订单，按签收月份线下结算</small></div>
 <div>${names.map(n=>`<div class="apart"><span>${esc(n)}</span><b>${money(sum(list.filter(o=>o[key]===n),'receivedTotal'))}</b></div>`).join('')}</div></div>`)+box('签收明细',list.length?table(['订单编号','采购档口','供货商','签收时间','预计金额','签收金额','操作'],list.map(o=>`<tr><td>${o.id}</td><td>${campusTag(o.campus)} ${esc(o.store)}</td><td>${o.supplier}</td><td>${cn(o.receivedAt)}</td><td>${money(o.total)}</td><td><b class="green">${money(o.receivedTotal)}</b></td><td>${btn('查看明细','detail',o.id,'link')}</td></tr>`).join('')):empty('当前月份无匹配的签收订单'))
}
function exportBill(){
 const rows=billRows()
 if(!rows.length)return toast('没有可导出的签收记录')
 const data=[['订单编号','档口','供货商','签收时间','预计金额','签收金额','食材','实收','单位','单价','实收小计','校区','订购量','实配量']]
 rows.forEach(o=>o.lines.forEach((p,i)=>data.push([role==='merchant'?mainNo(o):o.id,o.store,o.supplier,cn(o.receivedAt),i?'':o.total,i?'':o.receivedTotal,p.name,p.actual,p.unit,p.price,lineAmount(p,p.actual).toFixed(2),o.campus,p.qty,shippedQty(p)])))
 data.push(['合计','','','',sum(rows,'total').toFixed(2),sum(rows,'receivedTotal').toFixed(2)])
 const text=data.map(row=>row.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')).join('\r\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/csv'}));a.download='校园食采-'+(account||'学校')+'-'+month+'月结.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function driverRows(){
 const history=page==='history'
 return orders().filter(o=>(history?!!o.deliveredAt:['待取货','配送中'].includes(o.status))&&
   (!date||(history?cn(o.deliveredAt).slice(0,10):o.date)===date)&&(!filter||o.status===filter)&&matches(o.id,o.address,o.store))
   .sort((a,b)=>history?b.deliveredAt-a.deliveredAt:a.date.localeCompare(b.date)||a.id.localeCompare(b.id))
}
function batchBar(rows){
 const button=(type,status,title,ic)=>{
  const n=rows.filter(o=>o.status===status).length
  return `<button class="${type==='pickupAll'?'collect':'primary'}" data-act="batch" data-id="${type}" ${n?'':'disabled'}>${icon(ic,20)}${title}<span>${n}</span></button>`
 }
 return `<div class="batch-bar"><div><strong>${campusTag(S.driver.campus)} ${esc(S.driver.supplier)} · ${esc(S.driver.name)}</strong><small>${date||'全部日期'} · 当前列表 ${rows.length} 单</small></div><div class="batch-buttons">${button('pickupAll','待取货','一键全取','package')}${button('deliverAll','配送中','一键全送达','truck')}</div></div>`
}
let batch=null
function confirmBatch(type){
 const pickup=type==='pickupAll'
 const rows=driverRows().filter(o=>o.status===(pickup?'待取货':'配送中'))
 if(!rows.length)return
 batch={type,driverId:S.driver.id,ids:rows.map(o=>o.id)}
 const n=rows.length
 const summary=rows.map(o=>`<li><b>${esc(o.address)}</b><small>${o.date} · ${o.id} · ${o.lines.length} 种食材</small></li>`).join('')
 modal(pickup?'确认全部取货':'确认全部送达',`<h3 class="batch-name">${campusTag(S.driver.campus)} ${esc(S.driver.supplier)} · ${esc(S.driver.name)}</h3>
 <p>${pickup?'以下 '+n+' 单将进入配送中。':'请确认以下 '+n+' 单均已送达，提交后由档口验收。'}</p>
 <ul class="batch-list">${summary}</ul>`,btn('取消','close')+btn((pickup?'确认取货':'确认送达')+'（'+n+' 单）',type,'','primary'))
}
function delivery(){
 const history=page==='history',route=page==='route'
 const rows=driverRows()
 const tools=`<div class="tools solo driver-tools">${search('搜索收货点、档口或订单号')}<label>${history?'送达日期':'送货日期'} <input id="date" type="date" value="${date}"></label>${btn('重置','clear','','link')}</div>`
 if(route){
 const rank=a=>({东:1,西:2,北:3})[a[0]]||4
 const stops=[...new Set(rows.map(o=>o.address))].sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b,'zh',{numeric:true}))
 return tools+box('建议送达顺序',`<p class="pad sub">按收货地点合并并排序，共 ${stops.length} 站。演示顺序不含实时路况。</p>`+stops.map((address,i)=>`<div class="stop"><b>${i+1}</b><div><h3>${esc(address)}</h3>${rows.filter(o=>o.address===address).map(o=>`<div class="flex">${btn(o.id+' · '+o.date,'detail',o.id,'link')}${pill(o.status)}</div>`).join('')}</div></div>`).join(''))
 }
 return tools+(history?'<div class="history-gap"></div>':tabs(['','待取货','配送中'])+batchBar(rows))+(rows.length?`<div class="cards driver-cards">${rows.map(o=>box('',`<div class="task"><div class="apart"><b>${o.id}</b>${pill(o.status)}</div><small>${history?cn(o.deliveredAt)+' 送达':o.date+' 送货'} · ${o.lines.length} 种食材</small>
 <div class="flex"><i>取</i>${o.supplier}</div><div class="flex"><i>送</i>${campusTag(o.campus)} ${esc(o.address)}</div>
 <div class="apart"><div class="flex">${o.lines.slice(0,3).map(thumb).join('')}</div>${btn(history?'查看凭证':o.status==='待取货'?'去取货':'确认送达','detail',o.id,history?'btn':'primary')}</div></div>`)).join('')}</div>`:empty(history?'暂无匹配的送达记录':'当前没有符合条件的配送任务'))
}
function purchasable(p){return p.active&&S.vendors.some(v=>v.name===p.supplier&&v.active)}
const samplePics=new Map(Object.entries({
  '菠菜':'greens','红皮鸡蛋':'eggs','老豆腐':'tofu','嫩豆腐':'tofu','内酯豆腐':'tofu','内脂豆腐':'tofu',
  '鲜牛肉':'beef','秋天小町大米':'rice','东北大米50斤':'rice','精品胡萝卜':'carrot','胡萝卜':'carrot',
  '精品水洗胡萝卜':'carrot','二级胡萝卜':'carrot','玉米':'corn','A级玉米':'corn',
  '鸡胸肉':'chicken','黄瓜':'cucumber','二级黄瓜':'cucumber','西红柿':'tomato','二级西红柿':'tomato',
  '小土豆':'potato','大土豆':'potato','中土豆':'potato','纯黄心土豆':'potato','土豆':'potato'
}))
const marketImage=p=>samplePics.has(p.name)?'/images/'+samplePics.get(p.name)+'.jpg':p.image
const hasPic=p=>marketImage(p)?.endsWith('.jpg')
const groupKey=p=>p.groupId||p.name.trim()
const specName=p=>p.spec==='1'+p.unit+'/'+p.unit?'按'+p.unit+'计价':p.spec
function marketCard(rows,count){
 if(isMobileShop())return mpCard(rows,count)
 const p=rows[0],same=rows.every(r=>r.spec===p.spec&&r.unit===p.unit)
 const price=Math.min(...rows.map(r=>r.price))
 const qty=sum(rows,r=>cart[r.id]||0)
 return favCard(p,`<button type="button" class="marketItem" data-act="choose" data-id="${esc(p.id)}" aria-label="${rows.length===1?'加购'+esc(p.name):'选择'+esc(p.name)+'的供货商'}" >
 <span class="producePic">${hasPic(p)?`<img src="${esc(marketImage(p))}" alt="" loading="lazy">`:`<span class="placeholder">${icon('shopping-basket',32)}${esc(p.category)}</span>`}${qty?`<b>已加 ${qty}</b>`:''}</span>
 <span class="produceInfo"><strong>${esc(p.name)}</strong><small>${count===1?esc(p.supplier):count+' 家供货'+(same?'':' · 多规格')}</small>
 <span class="apart"><span class="marketPrice">${same?`${money(price)}<small>/${esc(p.unit)}${rows.some(r=>r.price>price)?' 起':''}</small>`:'选规格'}</span><span class="addCircle">${icon('plus',21)}</span></span></span></button>`)
}
function showOffers(id,focusId){
 const p=product(id)
 const rows=S.products.filter(r=>groupKey(r)===groupKey(p)&&purchasable(r)&&(!vendorFilter||vendorFilter===r.supplier))
 if(rows.length===1&&!focusId){
   const item=rows[0]
   setCount(item.id,(cart[item.id]||0)+1)
   return
 }
 const specs=new Map()
 for(const r of rows){
   const k=specName(r)
   if(!specs.has(k))specs.set(k,[])
   specs.get(k).push(r)
 }
 const qty=sum(rows,r=>cart[r.id]||0)
 const body=[...specs].map(([k,items])=>`<section class="supplierList"><h4>${esc(k)}</h4>${items.sort((a,b)=>a.price-b.price).map(r=>{
 const n=cart[r.id]||0
 return `<div class="vendorLine"><div>${esc(r.supplier)}</div><strong>${money(r.price)}<small>/${esc(r.unit)}</small></strong><div class="qty">${n?btn('','fewer',r.id,'round','minus')+'<b>'+n+'</b>':''}${btn('','more',r.id,'round','plus')}</div></div>`
 }).join('')}</section>`).join('')
 panel.classList.add('picker')
 panel.setAttribute('aria-label','选择供货商')
 const scroll=panel.scrollTop
 modal(`<span class="pickerTitle">${hasPic(p)?`<img class="thumb" src="${esc(marketImage(p))}" alt="">`:''}<span>${esc(p.name)}<small>选择供货商</small></span></span>`,body,btn(qty?'完成 · 已加 '+qty:'完成','close','','primary'))
 panel.dataset.group=id
 if(focusId){
   panel.scrollTop=scroll
   Array.from(panel.querySelectorAll('[data-act=more]')).find(el=>el.dataset.id===focusId)?.focus({preventScroll:true})
 }
}
panel.addEventListener('close',()=>{panel.classList.remove('picker');panel.removeAttribute('aria-label');delete panel.dataset.group})
panel.addEventListener('click',e=>{if(e.target===panel&&panel.classList.contains('picker'))panel.close()})
let visibleCount=36,category='',onlyMultiple=false,marketRows=[]
const moreProducts=new IntersectionObserver(entries=>{
 for(const e of entries){
  if(!e.isIntersecting||!e.target.isConnected||(!isMobileShop()&&page!=='buy'))continue
  moreProducts.unobserve(e.target)
  const next=marketRows.slice(visibleCount,visibleCount+36)
  $('.marketGrid').insertAdjacentHTML('beforeend',next.map(g=>marketCard(g.rows,g.count)).join(''))
  visibleCount+=next.length
  if(visibleCount<marketRows.length)moreProducts.observe(e.target)
  else e.target.textContent='全部商品已显示'
 }
},{rootMargin:'600px'})
function orderingInfo(){
 return `<div class="ordering"><span>每日 <b>${esc(S.cutoff)}</b> 截单</span><span>最早 ${esc(S.earliestDate?.slice(5).replace('-','月'))}日送达</span>${role==='school'?btn('设置截单时间','configure','','link'):''}</div>`
}
function configure(){
 modal('每日截单时间',`<label>全校统一截单时间（北京时间）<input id="cutTime" type="time" required value="${esc(S.cutoff)}"></label><p>全天可下单。截单前最早次日送达，截单后顺延一天。供货商接单或截单后，商户不能再修改订单。</p><small>修改后立即生效，也会影响待接单订单的可修改时间。</small>`,btn('保存','setCutoff','','primary'))
}
function cartItem(p){
 const id=p.id
 return `<div class="box compare"><div class="apart"><div class="flex"><img class="thumb" src="${esc(marketImage(p))}" alt=""><div><h3>${esc(p.name)}</h3><small>${esc(p.supplier)} · ${esc(specName(p))}</small></div></div>${btn('删除','removeItem',id,'link removeItem')}</div>
 <div class="offer"><span>${money(p.price)}/${esc(p.unit)}</span><strong>${money(p.price*cart[id])}</strong>
 <div class="qty">${btn('','sub',id,'round','minus')}<input aria-label="${esc(p.supplier+p.name)}数量" type="number" min="0" max="999" data-qty="${esc(id)}" value="${cart[id]}">${purchasable(p)?btn('','add',id,'round','plus'):'暂停供货'}</div></div></div>`
}
function shopView(){
 const isCart=page==='cart', active=S.products.filter(purchasable)
 const full=S.products.filter(p=>cart[p.id])
 if(isCart&&!Object.keys(cart).length)return box('',empty('购物车里还没有食材')+`<div class="center">${btn('去选食材','go','buy','primary')}</div>`)
 const groups=new Map()
 const visible=isCart?full:active.filter(p=>!vendorFilter||p.supplier===vendorFilter)
 for(const p of visible){
   const key=isCart?p.id:(p.groupId||p.name.trim())
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(p)
 }
 const candidates=[]
 for(const rows of groups.values()){
   const count=new Set(rows.map(p=>p.supplier)).size
   if(!isCart&&(!favVisible(rows)||(onlyMultiple&&count<2)||(category&&!rows.some(p=>p.category===category))||!rows.some(p=>matches(p.name,p.id,p.supplier,p.category,p.vendorCode||''))))continue
   candidates.push({rows,count})
 }
 if(!isCart)candidates.sort((a,b)=>Number(hasPic(b.rows[0]))-Number(hasPic(a.rows[0]))||Number(b.count>1)-Number(a.count>1))
 moreProducts.disconnect()
 marketRows=isCart?[]:candidates
 const selected=isCart?candidates:candidates.slice(0,visibleCount)
 if(!isCart&&candidates.length>visibleCount)queueMicrotask(()=>{const t=$('#moreProducts');if(t)moreProducts.observe(t)})
 const tools=isCart?`<div class="apart results"><span>共 <b>${full.length}</b> 项商品</span>${btn('清空购物车','emptyCart','','link removeItem')}</div>`:`<div class="tools solo marketTools">${search('搜索品名或供货商')}${select('category',['',...new Set(active.map(p=>p.category))],category,'全部分类')}${select('vendorFilter',['',...S.vendors.filter(x=>x.active).map(v=>v.name)],vendorFilter,'全部供货商')}<label><input type="checkbox" id="multi" ${onlyMultiple?'checked':''} ${vendorFilter?'disabled':''}>仅多家供货</label>${favFilter()}${btn('重置','clear','','link')}</div>
 <div class="apart results"><span>共 <b>${candidates.length}</b> 种商品</span></div>`
 const cards=selected.map(({rows,count})=>isCart?cartItem(rows[0]):marketCard(rows,count)).join('')
 const tail=!isCart&&cards?`<div id="moreProducts">${visibleCount<candidates.length?'':'全部商品已显示'}</div>`:''
 return tools+(cards?`<div class="${isCart?'compares':'marketGrid'}">${cards}</div>`:empty('没有匹配的商品'))+tail+
 cartSummary(full,isCart)
}
function cartSummary(full,isCart){
 return (full.length?`<div class="sticky apart"><div>已选 ${full.length} 项　<b>${money(sum(full,p=>p.price*cart[p.id]))}</b></div>${isCart?btn('确认下单','checkout','','primary'):btn('查看购物车','go','cart','primary','shopping-cart')}</div>`:'')
}
function modal(title,body,foot=''){
 clearTimeout(toastTimer)
 $('#toast').classList.remove('show')
 document.body.appendChild($('#toast'))
 panel.innerHTML=`<form id="dialogForm"><div class="dialoghead apart"><h2>${title}</h2>${btn('','close','','bare','x')}</div><section class="dialogbody">${body}</section>${foot?`<div class="dialogfoot">${foot}</div>`:''}</form>`
 if(!panel.open)panel.showModal()
 panel.scrollTop=0
}
const linesHtml=(o,editing=false)=>o.lines.map(p=>`<div class="itemrow">${thumb(p)}<div><b>${esc(p.name)}${role==='merchant'&&p.spec==='1'+p.unit+'/'+p.unit?'':' · '+esc(p.spec)}</b>${role==='merchant'?'':`<small>${esc(p.id)}</small>`}<small>${money(p.price)}/${p.unit} × ${p.qty}${p.unit}</small>${p.weight!=null?`<small class="green">实配 ${p.weight}${esc(p.unit)}</small>`:''}</div>
 ${editing?`<label>实收 <input class="actual" type="number" min="0" max="999" required value="${p.qty}" name="${p.id}"> ${p.unit}</label>`:`<div><b>${money(lineAmount(p,o.issue?.actual[p.id]??p.actual??shippedQty(p)))}</b>${o.issue?`<small>实收 ${o.issue.actual[p.id]}${p.unit}</small>`:''}</div>`}</div>`).join('')
const picture=(s)=>typeof s==='string'&&/^data:image\/(jpeg|png);base64,/.test(s)?`<img class="proof" src="${esc(s)}" alt="现场凭证">`:''
function detail(id){
 if(root.classList.contains('phoneDelivery'))return phoneDriverDetail(id)
 if(role==='merchant')return merchantDetail(id)
 const o=find(id)
 if(!o)return toast('当前身份没有此订单')
 const status=o.status
 const weighMode=role==='supplier'&&status==='分拣中'&&o.lines.some(p=>p.weighable)
 let foot='',extra=''
 const a=(label,type,cls='primary')=>btn(label,type,id,cls)
 if(role==='supplier'){
 if(status==='待接单')foot=a('接单并开始分拣','accept')
 if(status==='分拣中')foot=(weighMode?a('保存实配量','weigh','btn'):'')+a('通知取货','ship')
 }
 if(role==='delivery'){
 if(status==='待取货')foot=a('确认取货','pickup')
 if(status==='配送中'){
 extra=`<h3>送达凭证</h3><label>现场照片（选填）<input type="file" id="photo" accept="image/*" capture="environment"></label><textarea id="note" maxlength="100" placeholder="放货位置或交接说明（选填）"></textarea>`
 foot=a('确认送达','deliver')
 }
 }
 if(role==='school'&&status==='待校方确认'){
 extra=`<textarea id="note" maxlength="100" placeholder="如需退回，请填写原因"></textarea>`
 foot=a('退回重填','reject','btn')+a('按实收确认','approve')
 }
 if(['supplier','delivery'].includes(role)&&!['已取消','待接单'].includes(status))foot=a('打印配送单','oneSlip','btn')+foot
 modal('订单详情',`<div class="apart"><b>${role==='merchant'?'订单号 ':''}${esc(o.id)}</b>${pill(status)}</div>
 <dl><dt>采购档口</dt><dd>${campusTag(o.campus)} ${esc(o.store)}</dd>${role==='merchant'?'':`<dt>供货商</dt><dd>${esc(o.supplier)}</dd>`}<dt>收货点</dt><dd>${esc(o.address)}</dd><dt>送货日期</dt><dd>${o.date}</dd><dt>采购备注</dt><dd>${esc(o.note)||'无'}</dd>
 ${o.driver?`<dt>配送员</dt><dd>${esc(o.driver)}</dd>`:''}${o.deliveredAt?`<dt>送达时间</dt><dd>${cn(o.deliveredAt)} ${esc(o.deliveryNote)}</dd>`:''}
 ${o.receivedAt?`<dt>签收时间</dt><dd>${cn(o.receivedAt)}</dd>`:''}</dl>${picture(o.proof)}
 ${o.rejectNote?`<div class="notice">退回原因　${esc(o.rejectNote)}</div>`:''}
 ${o.issue?`<div class="notice"><b>${esc(o.issue.type)}</b>　${esc(o.issue.note)}${(o.issue.photos||[]).map(picture).join('')}</div>`:''}
 <h3>${weighMode?'称重分拣':'食材明细'}</h3>${weighMode?weighing(o):linesHtml(o)}
 ${!weighMode&&o.lines.some(p=>p.weight!=null)?`<div class="apart total green">实配金额<b>${money(suppliedAmount(o))}</b></div>`:''}
 <div class="apart total">预计金额 <b>${money(o.total)}</b></div>
 ${o.issue||o.receivedAt?`<div class="apart total green">${o.receivedAt?'签收金额':'按实收核算'}<strong>${money(o.receivedTotal??sum(o.lines,p=>lineAmount(p,o.issue.actual[p.id])))}</strong></div>`:''}${extra}`,foot)
 if(weighMode)bindWeights(o)
}
async function reorder(id){
 const scope=scopeVersion,store=account
 sending=true
 try{
  const response=await apiFetch('/api/state',{cache:'no-store'})
  if(!response.ok)throw Error('无法获取最新价格，请稍后重试')
  const latest=await response.json()
  if(scope!==scopeVersion||role!=='merchant'||store!==account)return
  const order=groupedOrders(latest.orders.filter(o=>o.store===store)).find(g=>g.id===id)
  if(!order)return toast('订单已变更，请刷新后重试')
  const next={...cart},needed=new Map(),skip=[],updates=new Set()
  for(const line of order.lines){
   const current=latest.products.find(p=>p.id===line.id)
   const label=line.name+'（'+line.supplier+'）'
   if(!current?.active||current.supplier!==line.supplier||current.unit!==line.unit||current.spec!==line.spec||!(current.price>0)||!latest.vendors.some(v=>v.name===current.supplier&&v.active)){
    skip.push(label+' 暂不可购')
    continue
   }
   needed.set(line.id,(needed.get(line.id)||0)+line.qty)
   if(current.price!==line.price)updates.add(label+' '+money(line.price)+' → '+money(current.price)+'/'+current.unit)
  }
  let added=0
  for(const [key,qty] of needed){
   const p=latest.products.find(x=>x.id===key)
   if((next[key]||0)+qty>999){skip.push(p.name+'（'+p.supplier+'）合计超过 999，未加入');continue}
   next[key]=(next[key]||0)+qty
   added++
  }
  if(!added){alert(['没有可加入的商品',...skip].join('\n'));return}
  if(skip.length&&!confirm([...skip,'其余商品加入购物车吗？'].join('\n')))return
  localStorage.setItem('harvest.cart.'+account,JSON.stringify(next))
  S=latest
  cart=next;mobileCartReset()
  panel.close()
  go('cart')
  if(updates.size)alert(['已按最新价格加入购物车',...updates].join('\n'))
  else toast('已按最新价格加入购物车，请核对后下单')
 }catch(e){toast('未能加载最新报价，请重试')}
 finally{sending=false}
}
async function refreshQuote(data,scope){
 const response=await apiFetch('/api/state',{cache:'no-store'})
 if(!response.ok)throw Error('无法获取最新报价，请重试')
 const latest=await response.json()
 if(scope!==scopeVersion||!panel.open)return true
 const changes=[]
 for(const item of data.items){
  const p=latest.products.find(x=>x.id===item.id)
  if(!p?.active||!latest.vendors.some(v=>v.name===p.supplier&&v.active))return false
  if(p.price!==item.price)changes.push(p.name+'（'+p.supplier+'） '+money(item.price)+' → '+money(p.price)+'/'+p.unit)
 }
 if(!changes.length)return false
 S=latest
 render()
 checkout(data,changes)
 return true
}
let checkoutIds=[]
function checkout(draft=null,changes=[]){
 const lines=S.products.filter(p=>checkoutIds.includes(p.id)).map(p=>({...p,qty:cart[p.id]}))
 token=draft?.token||(Date.now()+'-'+Math.random())
 modal('确认订单',`${changes.length?`<div class="notice">价格已更新，请重新确认<br>${changes.map(esc).join('<br>')}</div>`:''}${orderingInfo()}${campusTag(S.stores.find(x=>x.name===account).campus)}<small>供货商接单或配送前一天截单后，订单将不能修改。</small><label>收货点<input required maxlength="60" id="address" value="${esc(savedAddress())}"></label><label>送货日期<input id="arrival" type="date" required value="${S.earliestDate}" min="${S.earliestDate}"></label>
 ${[...new Set(lines.map(p=>p.supplier))].map(s=>`<h3>${s}</h3>${linesHtml({lines:lines.filter(p=>p.supplier===s)})}`).join('')}
 <textarea id="note" maxlength="160" placeholder="采购备注（选填）"></textarea><div class="apart total">预计金额<b>${money(sum(lines,p=>p.price*p.qty))}</b></div><div id="mergeHint" class="notice"></div>`,btn('提交订单','create','','primary'))
 if(draft){
   $('#address').value=draft.address
   $('#arrival').value=draft.date<S.earliestDate?S.earliestDate:draft.date
   $('#note').value=draft.note
 }
 mergeHint()
 $('#arrival').addEventListener('input',mergeHint)
 $('#address').addEventListener('input',mergeHint)
}
async function photo(){
 const file=$('#photo').files[0];if(!file)return ''
 if(file.size>15*1024*1024)throw Error('请选择 15 MB 以内的照片')
 const img=await createImageBitmap(file),canvas=document.createElement('canvas')
 const ratio=Math.min(840/Math.max(img.width,img.height),1)
 canvas.width=img.width*ratio;canvas.height=img.height*ratio
 canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close()
 return canvas.toDataURL('image/jpeg',.72)
}
function confirmRemoval(p,source,last=false){
 const item=p.supplier+'的「'+p.name+'」'
 return confirm(last?'删除'+item+'后将取消整笔订单，确定删除吗？':'确定从'+source+'删除'+item+'吗？')
}
function setCount(id,n){
 if(!Number.isInteger(n)||n<0||n>999){render();return toast('数量应为 0 至 999 的整数')}
 if(n===0&&cart[id]&&!confirmRemoval(product(id),'购物车')){
   const input=document.querySelector('[data-qty="'+CSS.escape(id)+'"]')
   if(input)input.value=cart[id]
   return false
 }
 if(n)cart[id]=n;else delete cart[id]
 localStorage.setItem('harvest.cart.'+account,JSON.stringify(cart))
 if(isMobileShop())return mpUpdate(id)
 if(page!=='buy')return render()
 if($('#cartBadge'))$('#cartBadge').textContent=Object.keys(cart).length||''
 const group=marketRows.find(g=>g.rows.some(r=>r.id===id))
 const card=group&&document.querySelector('.marketItem[data-id="'+CSS.escape(group.rows[0].id)+'"]')
 if(!card)return render()
 const qty=sum(group.rows,r=>cart[r.id]||0)
 const pic=card.querySelector('.producePic')
 pic.querySelector('b')?.remove()
 if(qty)pic.insertAdjacentHTML('beforeend','<b>已加 '+qty+'</b>')
 const content=$('#content')
 content.querySelector('.sticky')?.remove()
 content.insertAdjacentHTML('beforeend',cartSummary(S.products.filter(p=>cart[p.id]),false))
}
function loadCart(){cart=JSON.parse(localStorage.getItem('harvest.cart.'+account)||'{}')}
async function action(type,id,target){
 if(sending&&type==='reorder'&&$('#quickLines')?.afterSave)return $('#quickLines').afterSave(()=>reorder(id))
 if(sending&&type==='close'&&$('#quickLines')?.closeAfterSave)return $('#quickLines').closeAfterSave()
 if(sending||!S)return
 const requestScope=scopeVersion
 const note=$('#note')?.value.trim()||''
 const data={type,id}
 if(isMobileShop()&&type.startsWith('mp'))return mpAction(type,id)
 switch(type){
 case 'menu':root.classList.toggle('open');return
 case 'logout':return logout()
 case 'switchStore':return changeBoundStore()
 case 'sync':await sync(true);return
 case 'close':panel.close();return
 case 'filter':filter=id;render();return
 case 'go':go(id,target.dataset.filter||'');return
 case 'detail':detail(id);return
 case 'reorder':await reorder(id);return
 case 'issueGroup':openGroupIssue(id);return
 case 'signGroup':if(!confirm('确认整单食材已全部收到且数量无误？'))return;data.orderNo=id;break
 case 'checkout':{
   checkoutIds=isMobileShop()?mobileCartIds():Object.keys(cart)
   if(!checkoutIds.length)return toast('请选择要结算的商品')
   sending=true
   try{
    const res=await apiFetch('/api/state',{cache:'no-store'})
    if(!res.ok)throw Error('获取最新价格失败，请重试')
    const latest=await res.json()
    if(requestScope!==scopeVersion||page!=='cart')return
    S=latest;render()
    if(checkoutIds.some(id=>!product(id)||!purchasable(product(id))))return toast('购物车有暂停供货的商品，请移除后再结算')
    checkout()
   }finally{sending=false}
   return
 }
 case 'emptyCart':{
   const count=Object.keys(cart).length
   if(count&&confirm('确认清空购物车中的全部 '+count+' 项商品吗？')){
    localStorage.removeItem('harvest.cart.'+account)
    cart={};mobileCartReset()
    render()
    toast('购物车已清空')
   }
   return
 }
 case 'export':exportBill();return
 case 'toPrep':location.hash='supplier/pick?'+encodeURIComponent(JSON.stringify([pickingDate(),campusFilter]));return
 case 'oneSlip':{const o=find(id);if(!o||o.status==='分拣中'&&!readyToShip(o))return toast('请先保存实配量');printSlips([o]);return}
 case 'prepPrint':case 'slips':printSelected(type,id);return
 case 'askAcceptAll':askAcceptAll();return
 case 'acceptAll':if(!acceptSnapshot||account!==acceptSnapshot.supplier)return;Object.assign(data,acceptSnapshot);break
 case 'ship':data.expectedWeighedAt=find(id).weighedAt??null;break
 case 'weigh':data.expectedWeighedAt=find(id).weighedAt??null;data.supplier=account;data.items=readWeights(find(id));break
 case 'removeItem':setCount(id,0);return
 case 'configure':configure();return
 case 'setCutoff':data.cutoff=$('#cutTime').value;break
 case 'accept':data.expectedItems=find(id).lines.map(({id,qty})=>({id,qty}));break
 case 'clear':resetFavFilter();campusFilter='';if(page==='goods')priceFilter='';category='';onlyMultiple=false;visibleCount=36;filter=date=query=vendorFilter='';render();return
 case 'choose':showOffers(id);return
 case 'more':case 'fewer':{
   const n=(cart[id]||0)+(type==='more'?1:-1)
   if(n>999)return toast('最多添加 999 份')
   if(setCount(id,n)===false)return
   showOffers(panel.dataset.group,id)
   return
 }
 case 'add':case 'sub':setCount(id,(cart[id]||0)+(type==='add'?1:-1));return
 case 'discardPrices':if(confirm('撤销本次尚未保存的所有改价？')){ownDrafts().clear();render()}return
 case 'setPrices':if(!preparePrices(data))return;break
 case 'toggle':data.type=page==='stores'?'store':'vendor';data.name=id;data.active=!S[page].find(x=>x.name===id).active
 if(!confirm('确定'+(data.active?'启用':'停用')+id+'？仅影响新订单。'))return;break
 case 'product':if(ownDrafts().has(id))return toast('请先保存或撤销这件商品的改价');data.active=!product(id).active;break
 case 'batch':confirmBatch(id);return
 case 'pickupAll':case 'deliverAll':
   if(!batch||batch.driverId!==S.driver?.id||type!==batch.type)return
   data.ids=batch.ids
   break
 case 'reject':data.note=note;if(!note)return toast('请填写退回原因');break
 case 'create': Object.assign(data,{store:account,token,address:$('#address').value.trim(),date:$('#arrival').value,note,items:checkoutIds.map(id=>({id,qty:cart[id],price:product(id).price}))});break
 case 'cancelGroup':{
   const parts=orders().filter(o=>mainNo(o)===id&&o.status!=='已取消')
   if(!parts.length||!parts.every(o=>o.editable))return toast('仅能取消尚未接单且未截单的订单')
   if(!confirm('确定取消订单 '+id+' 的全部商品？'))return
   Object.assign(data,{type:'editGroup',cancelAll:true,orderNo:id,changes:parts.map(o=>({id:o.id,expectedItems:o.lines.map(({id,qty})=>({id,qty})),items:[]}))})
   break
 }
 case 'cancel':data.expectedItems=find(id).lines.map(({id,qty})=>({id,qty}));if(!confirm('确定取消这笔订单？'))return;break
 }
 if(panel.open&&!$('#dialogForm').reportValidity())return
 sending=true;target.disabled=true
 try{
 if(type==='deliver'){data.proof=await photo();data.note=note}
 if(type==='reportGroup'&&!prepareGroupIssue(data,await photo()))return
 const isDriver=!!S?.driver
 if(requestScope!==scopeVersion)return
 if(isDriver)data.driverId=S.driver.id
 const res=await apiFetch(isDriver?'/api/driver/action':'/api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const result=await res.json()
 if(requestScope!==scopeVersion)return
 if(!res.ok){
 if(res.status===409&&type==='create'&&await refreshQuote(data,requestScope))return
 if(res.status===409){panel.close();toast(result.error+'，请重新确认');setTimeout(()=>sync(),100);return}
 throw Error(result.error||'提交失败，请重试')
 }
 if(type==='setPrices'){
   const drafts=vendorDrafts.get(data.supplier)
   for(const item of data.items)if(Number(drafts?.get(item.id)?.text)===item.price)drafts.delete(item.id)
   if(priceFilter==='已修改'&&!drafts.size)priceFilter='最近调价'
 }
 const merged=type==='create'&&orders().some(o=>mainNo(o)===result.createdOrderNo)
 stateTag='';S=result;offline=false;panel.close()
 if(type==='weigh'){render();detail(id);toast('实配量已保存');return}
 if(type==='acceptAll'){date=data.date;acceptSnapshot=null;render();toast('已接 '+data.items.length+' 单，可进入备货汇总');return}
 if(type==='pickupAll'||type==='deliverAll'){
   batch=null
   if(type==='pickupAll'&&filter==='待取货')filter='配送中'
   render()
   toast('已'+(type==='pickupAll'?'取货':'送达')+' '+data.ids.length+' 单')
   return
 }
 if(type==='create'){rememberAddress(data.address);for(const id of checkoutIds)delete cart[id];if(Object.keys(cart).length)localStorage.setItem('harvest.cart.'+account,JSON.stringify(cart));else localStorage.removeItem('harvest.cart.'+account);go('orders');toast((merged?'已合并到订单 ':'已提交订单 ')+result.createdOrderNo)}
 else{render();toast(({setCutoff:'已更新每日截单时间',cancelGroup:'订单已取消',accept:'已接单，可查看分拣清单',ship:'已通知配送员取货',deliver:'已送达，等待档口签收',approve:'已确认并计入月结',setPrices:'已更新 '+(data.items?.length||0)+' 项价格，立即生效',signGroup:'整单签收成功，已计入月结',reportGroup:'已提交学校审核',pickup:'已取货，开始配送'})[type]||'操作成功')}
 }catch(e){toast(e.message==='Failed to fetch'?'请检查网络和服务是否运行':e.message)}
 finally{sending=false;target.disabled=false;if(!S)sync()}
}
document.addEventListener('submit',e=>e.preventDefault())
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-act]')
 if(e.target.closest('a')){
 root.classList.remove('open')
 if(e.target.closest('a').hash===location.hash){e.preventDefault();navigate()}
 }
 if(t){e.preventDefault();action(t.dataset.act,t.dataset.id,t).catch(e=>toast(e.message))}
})
document.addEventListener('input',e=>{
 if(e.target.id==='search'){
 visibleCount=36;query=e.target.value;const pos=e.target.selectionStart
 if(!e.isComposing&&(phoneOpsActive()||schoolPhone())){
   // Keep the active input mounted so that mobile keyboards stay open.
   const block=e.target.closest('.pdSearch,.psTools,.vpFilter,.ppFilters,.scTools')
   if(block){
    const next=document.createElement('div')
    next.innerHTML=phoneOpsContent()
    const base=next.querySelector('.pdSearch,.psTools,.vpFilter,.ppFilters,.scTools')
    while(block.nextSibling)block.nextSibling.remove()
    while(base.nextSibling)block.parentNode.append(base.nextSibling)
    return
   }
 }
 if(!e.isComposing&&isMobileShop()&&$('.mpBrowse')){
   const current=$('.mpSearch'),next=document.createElement('div')
   next.innerHTML=mpBrowse()
   const target=next.querySelector('.mpSearch')
   while(current.nextSibling)current.nextSibling.remove()
   current.after(...Array.from(target.parentNode.children).slice(page==='buy'?2:1))
   window.scrollTo(0,0)
   return
 }
 if(!e.isComposing){$('#content').innerHTML=content();$('#search').focus({preventScroll:true});$('#search').setSelectionRange(pos,pos)}
 }
})
document.addEventListener('change',e=>{
 const el=e.target,v=el.value
 if(el.dataset.qty)return setCount(el.dataset.qty,Number(v))
 switch(el.id){
 case 'campusFilter':if(page==='pick'||page==='tasks')date=pickingDate();campusFilter=v;break
 case 'multi':onlyMultiple=el.checked;visibleCount=36;break
 case 'priceFilter':priceFilter=v;break
 case 'category':category=v;visibleCount=36;break
 case 'vendorFilter':vendorFilter=v;visibleCount=36;onlyMultiple=false;break
 case 'pickDate':case 'date':date=v;break
 case 'month':month=v||day().slice(0,7);break
 default:return
 }
 render()
})
async function sync(force=false){
 if(atEntrance()||locked||sending)return
 locked=true
 const current=scopeVersion
 try{
 const before=S?.rev
 const endpoint=loginUser.role==='delivery'?'/api/driver/state':'/api/state'
 const res=await apiFetch(endpoint,{cache:'no-store',headers:!force&&S&&stateTag?{'If-None-Match':stateTag}:{}})
 if(res.status===401){location.reload();return}
 if(res.status===304){if(offline){offline=false;render()}return}
 if(!res.ok)throw Error()
 const result=await res.json()
 if(current!==scopeVersion||sending||panel.open||before!==S?.rev)return
 if(!S){stateTag=res.headers.get('etag');S=result;offline=false;navigate()}
 else if(result.rev!==S.rev||result.earliestDate!==S.earliestDate||offline||force){
 if(!force&&document.activeElement.matches('input,textarea,select'))return
 stateTag=res.headers.get('etag');S=result;offline=false;render()
 }
 if(force)toast('已同步最新数据')
 }catch(e){
 if(current!==scopeVersion)return
 if(!S)root.innerHTML='<div class="empty">连接中断，请检查网络和服务。</div>'
 else if(!offline){offline=true;const badge=$('.live');if(badge){badge.textContent='服务断开';badge.classList.add('off')}}
 if(force)toast('连接失败，请检查网络和服务')
 }finally{if(current===scopeVersion)locked=false}
}
let stateTag=''
startAccount()
setInterval(()=>{
 if(document.hidden||!loginUser)return
 if(!panel.open)sync()
 else apiFetch('/api/session',{cache:'no-store'}).catch(()=>{})
},3200)
window.addEventListener('focus',()=>sync())
window.addEventListener('storage',e=>{
 if(role==='merchant'&&S&&e.key==='harvest.cart.'+account){
   loadCart()
   if(panel.open)panel.close()
   render()
   toast('购物车已在另一页面更新')
 }
})
