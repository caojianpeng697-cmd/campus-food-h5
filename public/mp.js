'use strict'
const mpScreen=matchMedia('(max-width:760px)')
const isMobileShop=()=>role==='merchant'&&mpScreen.matches
mpScreen.addEventListener('change',()=>{if(S&&role==='merchant'&&!atEntrance())navigate()})
function mpRemember(){
 history.replaceState({...history.state,browse:{query,category,vendorFilter,visibleCount,y:scrollY,rail:$('.mpRail')?.scrollTop,rows:$('.mpRows')?.scrollTop}},'')
}
function mpRestore(){
 const s=history.state?.browse
 if(!s||!isMobileShop()||!$('.mpBrowse'))return
 query=s.query;category=s.category;vendorFilter=s.vendorFilter;visibleCount=s.visibleCount
 $('#content').innerHTML=mpBrowse()
 window.scrollTo(0,s.y)
 if($('.mpRail')){$('.mpRail').scrollTop=s.rail;$('.mpRows').scrollTop=s.rows}
 history.replaceState({...history.state,browse:null},'')
}
const mpTabs=[['buy','首页','house'],['category','分类','layout-grid'],['cart','购物车','shopping-cart'],['orders','订单','clipboard-list'],['mine','我的','user-round']]
const mpTitles={buy:'校园食采',category:'食材分类',orders:'我的订单',cart:'购物车',mine:'我的',bills:'月结账单',saved:'我的收藏',regular:'常购清单',product:'商品详情',vendor:'供货商商品'}
const mpIcon=(key,size=20)=>`<img width="${size}" height="${size}" src="/icons/${key}.png" alt="">`
function mobileRender(){
 const title=page==='vendor'?filter:mpTitles[page]
 document.title=title+' · 校园食采'
 const main=mpTabs.some(t=>t[0]===page)
 const scroll=$('.mpRows')?.scrollTop
 root.className='shopMobile'
 root.innerHTML=`<div class="mpTop">${main?'<button data-act="logout">退出</button>':`<a href="#merchant/buy" data-act="mpBack" aria-label="返回">${mpIcon('chevron-right')}</a>`}<b>${esc(title)}</b><button data-act="sync" aria-label="同步数据">${offline?'离线':icon('refresh-cw',17)}</button></div><div id="content">${mobileContent()}</div>
 <div class="mpDock" role="navigation">${mpTabs.map(([k,label,i])=>`<a href="#merchant/${k}" ${page===k?'aria-current="page"':''}>${mpIcon(i+(page===k?'-on':''),24)}${label}${k==='cart'?`<b id="cartBadge">${Object.keys(cart).length||''}</b>`:''}</a>`).join('')}</div>`
 if(scroll&&$('.mpRows'))$('.mpRows').scrollTop=scroll
}
function mobileContent(){
 switch(page){
 case 'mine':return mobileMine()
 case 'bills':return mobileBills()
 case 'cart':return mobileCart()
 case 'orders':return mobileOrders()
 case 'product':return mpDetail()
 default:return mpBrowse()
 }
}
function mpBrowse(){
 const home=page==='buy',rail=page==='category',store=S.stores.find(s=>s.name===account)
 const active=S.products.filter(purchasable),freq=new Map(),groups=new Map()
 if(page==='regular')for(const o of orders())if(o.status!=='已取消')for(const l of o.lines)freq.set(l.id,(freq.get(l.id)||0)+1)
 for(const p of active){
  if(vendorFilter&&vendorFilter!==p.supplier)continue
  const key=groupKey(p)
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(p)
 }
 marketRows=[]
 for(const rows of groups.values()){
  if(category&&!rows.some(p=>p.category===category)||!rows.some(p=>matches(p.name,p.category,p.supplier)))continue
  if(page==='saved'&&!merchantPrefs.has(rows[0]))continue
  const times=sum(rows,p=>freq.get(p.id)||0)
  if(page==='regular'&&!times)continue
  rows.sort((a,b)=>a.price-b.price)
  marketRows.push({rows,times,count:new Set(rows.map(p=>p.supplier)).size})
 }
 marketRows.sort((a,b)=>b.times-a.times||Number(!!hasPic(b.rows[0]))-Number(!!hasPic(a.rows[0]))||Number(b.count>1)-Number(a.count>1))
 moreProducts.disconnect()
 if(marketRows.length>visibleCount)queueMicrotask(()=>{const t=$('#moreProducts');if(t)moreProducts.observe(t)})
 const list=marketRows.length?`<div class="marketGrid">${marketRows.slice(0,visibleCount).map(g=>mpCard(g.rows,g.count)).join('')}</div><div id="moreProducts">${marketRows.length<=visibleCount?'全部商品已显示':''}</div>`:empty(query||vendorFilter?'没有找到匹配的食材':page==='saved'?'在商品详情中点星标即可收藏':page==='regular'?'下单后，常买的食材会出现在这里':'暂无食材')
 return `<div class="mpBrowse ${rail?'mpCategory':''}">
 ${home?`<div class="mpLocation">${mpIcon('map-pin',18)}<strong>${esc(store?.campus)} · ${esc(account)}</strong>${storeSwitch()}</div>`:''}
 <div class="mpSearch"><div>${mpIcon('search')}<input id="search" type="search" enterkeyhint="search" aria-label="搜索食材" placeholder="搜索${rail?'分类、':''}食材或供货商" value="${esc(query)}"><button data-act="mpSearch">搜索</button></div></div>
 ${home?`<div class="mpTime">${mpIcon('clock-3',16)}每日 ${esc(S.cutoff)} 截单 · 最早 ${esc(S.earliestDate.slice(5).replace('-','月'))}日配送</div>${query?'':`<div class="mpHero"><b>新鲜食材直达</b>学校按月线下结算</div><div class="mpQuick"><a href="#merchant/saved">${mpIcon('star')}我的收藏${mpIcon('chevron-right',16)}</a><a href="#merchant/regular">${mpIcon('history')}常购清单${mpIcon('chevron-right',16)}</a></div>`}`:''}
 <div class="mpHeading"><b>${query?'搜索结果':home?'今日食材':marketRows.length+' 种食材'}</b>${page==='vendor'?'':`<div>${esc(vendorFilter||'全部供货商')}${mpIcon('chevron-down',16)}${select('vendorFilter',['',...new Set(active.map(p=>p.supplier))],vendorFilter,'全部供货商')}</div>`}</div>
 ${rail?`<div class="mpSplit"><div class="mpRail">${['',...new Set(active.map(p=>p.category))].map(c=>`<button aria-pressed="${category===c}" data-act="mpCategory" data-id="${esc(c)}">${esc(c||'全部')}</button>`).join('')}</div><div class="mpRows">${list}</div></div>`:list}</div>`
}
function mpCard(rows,count){
 const p=rows[0],id=esc(p.id),qty=sum(rows,r=>cart[r.id]||0)
 return `<div class="mpCard" data-key="${id}"><div class="mpPic" data-act="mpProduct" data-id="${id}"><img loading="lazy" src="${esc(marketImage(p))}" alt="${esc(p.name)}"><button data-act="mpOffers" data-id="${id}" ${qty?'':'hidden'}>已加 ${qty}</button></div>
 <div class="mpInfo"><button class="mpName" data-act="mpProduct" data-id="${id}">${esc(p.name)}</button><button data-act="mpOffers" class="mpSeller" data-id="${id}">${count===1?esc(p.supplier):count+' 家供货商'}</button>
 <div class="mpPrice"><button data-act="mpOffers" data-id="${id}">¥<b>${fmt(p.price)}</b><span>/${esc(p.unit)}${rows.length>1?' 起':''}</span></button><button data-act="choose" aria-label="加购${esc(p.name)}" data-id="${id}">+</button></div></div></div>`
}
function mpDetail(){
 const p=product(filter)
 if(!p)return empty('暂无该商品')
 const rows=S.products.filter(x=>groupKey(x)===groupKey(p)&&purchasable(x)).sort((a,b)=>a.price-b.price)
 return `<div class="mpDetail"><img src="${esc(marketImage(p))}" alt="${esc(p.name)}"><div><h2>${esc(p.name)}</h2><button class="favToggle" data-favorite="${esc(p.id)}" aria-pressed="${merchantPrefs.has(p)}" aria-label="收藏商品">★</button></div>
 ${rows.map(x=>`<div><button data-act="mpVendor" data-id="${esc(x.supplier)}">${esc(x.supplier)} ›<small>${esc(specName(x))} · ${money(x.price)}/${esc(x.unit)}</small></button><div>${cart[x.id]?'已加 '+cart[x.id]+' ':''}${btn('加入购物车','add',x.id,'primary')}</div></div>`).join('')||empty('暂无供货')}</div>`
}
function mpUpdate(id){
 if(!$('.mpBrowse'))return render()
 $('#cartBadge').textContent=Object.keys(cart).length||''
 const group=marketRows.find(g=>g.rows.some(r=>r.id===id))
 if(!group)return
 const badge=$('.mpCard[data-key="'+CSS.escape(group.rows[0].id)+'"] .mpPic button')
 if(badge){
  const qty=sum(group.rows,r=>cart[r.id]||0)
  badge.hidden=!qty;badge.textContent='已加 '+qty
 }
}
function mpAction(type,id){
 switch(type){
 case 'mpBack':if(history.state?.fromMerchant)history.back();else go('buy');break
 case 'mpProduct':if($('.mpBrowse'))mpRemember();go('product',id);break
 case 'mpVendor':go('vendor',id);break
 case 'mpOffers':showOffers(id,id);break
 case 'mpSearch':$('#search').blur();window.scrollTo(0,0);break
 case 'mpCategory':{
  const y=$('.mpRail').scrollTop
  category=id;visibleCount=36;$('#content').innerHTML=mpBrowse();$('.mpRail').scrollTop=y
  break
 }
 }
}
window.addEventListener('hashchange',e=>{
 if(e.oldURL.includes('#merchant/')&&/#merchant\/(product|vendor|saved|regular|bills)\b/.test(e.newURL)&&!history.state)
  history.replaceState({fromMerchant:true},'')
})
