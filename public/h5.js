'use strict'
let loginUser=null
const atEntrance=()=>!loginUser
const localHost=['127.0.0.1','localhost'].includes(location.hostname)
const schoolPhone=()=>role==='school'&&mpScreen.matches
function enforceHome(){
 const home=loginUser.role
 if(location.hash.split('/')[0]!=='#'+home)history.replaceState(null,'','#'+home+'/'+menus[home][0])
}
const hasStoreChoice=user=>user?.role==='merchant'&&user.stores?.length>1
const storeKey=user=>'harvest.store.'+user.username
function storeSwitch(){
 return hasStoreChoice(loginUser)?'<button class="storeSwitch" type="button" data-act="switchStore">切换档口</button>':''
}
function changeBoundStore(){
 if(!hasStoreChoice(loginUser))return
 sessionStorage.removeItem(storeKey(loginUser))
 history.replaceState(null,'','#merchant/buy')
 location.reload()
}
async function enterBoundAccount(user,fresh=false){
 if(hasStoreChoice(user)){
  const key=storeKey(user)
  if(fresh)sessionStorage.removeItem(key)
  const selected=user.stores.find(s=>s.active&&s.name===sessionStorage.getItem(key))
  if(!selected){
   root.className='entry loginScreen'
   document.title='选择档口 · 校园食采'
   root.innerHTML=`<div class="entryWrap storeChoice"><div class="orchard"><div>${icon('sprout',25)} 校园食采</div><h1>选择档口</h1></div>
   <div class="entryBody"><h2>本次为哪个档口采购？</h2>
   ${user.stores.map((s,i)=>`<button type="button" class="storeOption" data-store="${i}" ${s.active?'':'disabled'}><div><small>${esc(s.campus)}</small><b>${esc(s.name)}</b></div>${s.active?icon('chevron-right',20):'已停用'}</button>`).join('')}
   <button type="button" class="link" id="leaveChoice">退出登录</button></div></div>`
   for(const button of root.querySelectorAll('[data-store]')){
    button.onclick=()=>{
     const store=user.stores[Number(button.dataset.store)]
     if(!store?.active)return
     sessionStorage.setItem(key,store.name)
     enterBoundAccount(user)
    }
   }
   $('#leaveChoice').onclick=async()=>{
    try{
     const result=await fetch('/api/logout',{method:'POST',headers:{'X-Harvest-User':encodeURIComponent(user.username)}})
     if(result.ok||result.status===401)location.reload()
     else toast('退出失败，请重试')
    }catch{toast('连接失败，请重试')}
   }
   return
  }
  user={...user,account:selected.name}
 }
 loginUser=user
 enforceHome()
 await sync()
}
async function apiFetch(url,options={}){
 const headers={...options.headers,'X-Harvest-User':encodeURIComponent(loginUser.username)}
 if(hasStoreChoice(loginUser))headers['X-Harvest-Store']=encodeURIComponent(loginUser.account)
 const response=await fetch(url,{...options,headers})
 if(response.status===401){
  if(hasStoreChoice(loginUser))sessionStorage.removeItem(storeKey(loginUser))
  location.reload()
 }
 return response
}
const inWechat=/MicroMessenger/i.test(navigator.userAgent)
async function startAccount(){
 const wx=new URLSearchParams(location.search).get('wx')
 if(wx)history.replaceState(null,'',location.pathname)

 try{
  const res=await fetch('/api/session',{cache:'no-store'})
  if(res.status===401){
   const message=wx==='disabled'?'账号已停用，请联系学校。':wx==='failed'||wx==='success'?'微信授权未完成，请重新登录。':''
   if(!inWechat)return entrance(message)
   try{
    const status=await fetch('/api/wechat/status',{cache:'no-store'})
    if(!status.ok)throw Error()
    return entrance(message,await status.json())
   }catch{return entrance(message||'暂时无法连接微信，请使用账号密码登录。')}
  }
  if(!res.ok)throw Error()
  await enterBoundAccount((await res.json()).user,wx==='success')
 }catch{entrance('连接失败，请检查服务后重试')}
}
async function logout(){
 if(!confirm('确认退出当前账号？'))return
 const res=await apiFetch('/api/logout',{method:'POST'})
 if(!res.ok)return toast('退出失败，请重试')
 if(hasStoreChoice(loginUser))sessionStorage.removeItem(storeKey(loginUser))
 history.replaceState(null,'',location.pathname)
 location.reload()
}
function entrance(message='',{enabled=false,pending=false}={}){
 panel.close()
 history.replaceState(null,'',location.pathname)
 root.className='entry loginScreen'
 document.title='登录 · 校园食采'
 root.innerHTML=`<div class="entryWrap"><div class="orchard"><div>${icon('sprout',25)} 东校区 · 西校区</div><h1>校园食采</h1></div>
 <div class="entryBody"><form id="signIn"><h2>${pending?'绑定微信':'账号登录'}</h2>
 ${pending?'<p class="wxTip">请输入已有账号和密码。绑定后，可用当前微信快捷登录。</p>':inWechat?(enabled?'<button id="wxLogin" type="button">微信快捷登录</button><small>首次使用需绑定已有账号</small>':'<p class="wxTip">微信登录暂未开通。请先使用账号密码登录，或联系学校配置服务号网页授权域名。</p>'):''}
 <label>账号<input name="username" autocomplete="username" required maxlength="64" autocapitalize="none" spellcheck="false" placeholder="请输入账号"></label>
 <label>密码<input name="password" type="password" autocomplete="current-password" required maxlength="128" placeholder="请输入密码"></label>
  ${pending?'<label>微信备注（选填）<input name="label" maxlength="20" autocomplete="off" placeholder="方便区分不同微信，最多 20 个字"></label>':''}
 <p id="loginError"  role="alert">${esc(message)}</p><button type="submit" class="primary">${pending?"绑定并登录":"登录"}</button>
 ${pending?'<button type="button" id="wxCancel">取消绑定，使用账号登录</button>':'<small>登录后自动进入对应工作台</small>'}</form>
 ${localHost?'<section class="connectPhone" id="connectPhone">正在获取手机访问地址…</section>':''}</div></div>`
 if(localHost)phoneConnection()
 if($('#wxLogin'))$('#wxLogin').onclick=()=>location.assign('/wechat/start')
 if(pending)$('#wxCancel').onclick=async e=>{
  const cancel=e.currentTarget,submit=$('#signIn button.primary')
  submit.disabled=cancel.disabled=true
  try{
   const res=await fetch('/api/wechat/cancel',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
   if(!res.ok)throw Error()
   entrance('',{enabled})
  }catch{$('#loginError').textContent='取消失败，请重试'}
  finally{submit.disabled=cancel.disabled=false}
 }
 $('#signIn').onsubmit=async e=>{
  e.preventDefault()
  const form=e.currentTarget,button=form.querySelector('button.primary'),cancel=form.querySelector('#wxCancel')
  if(button.disabled)return
  if(cancel)cancel.disabled=true
  button.disabled=true
  $('#loginError').textContent=''
  try{
   const res=await fetch(pending?'/api/wechat/bind':'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))})
   const info=await res.json()
   if(!res.ok)return $('#loginError').textContent=info.error||'登录失败，请重试'
   await enterBoundAccount(info.user,true)
  }catch{$('#loginError').textContent='连接失败，请稍后重试'}
  finally{button.disabled=false;if(cancel)cancel.disabled=false}
 }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
async function phoneConnection(){
 const box=document.getElementById('connectPhone')
 try{
   const res=await fetch('/api/local-info',{cache:'no-store'})
   if(!res.ok)throw Error()
   const {urls}=await res.json()
   if(!urls.length){
     box.innerHTML='<h2>仅本机访问</h2><small>如需手机联调，请在可信局域网内设置 H5_LAN=1 后重新启动服务。</small>'
     return
   }
   box.innerHTML=`<h2>手机扫码打开</h2><small>请连接与电脑相同的局域网</small>
   <div id="phoneQR"></div><div id="lanLink"></div>
   ${urls.length>1?`<select aria-label="本机网络地址">${urls.map(u=>`<option>${esc(u)}</option>`).join('')}</select>`:''}
`
   const draw=url=>{
     const qr=qrcode(0,'M')
     qr.addData(url)
     qr.make()
     box.querySelector('#phoneQR').innerHTML=qr.createSvgTag(5,4)
     box.querySelector('#lanLink').textContent=url
   }
   draw(urls[0])
   if(urls.length>1)box.querySelector('select').onchange=e=>draw(e.target.value)
 }catch{box.innerHTML='<h2>本机访问</h2><small>暂未检测到可供手机连接的局域网地址。连接网络后请重启服务。</small>'}
}
function dock(){
 const tabs=menus[role].slice(0,role==='school'?4:5)
 const names={home:'总览',orders:'订单',issues:'异常',quotes:'价格',tasks:'工作台',pick:'备货',goods:'调价',bills:'月结',delivery:'任务',route:'路线',history:'记录',buy:'选购',cart:'购物车'}
 return `<div class="dock" role="navigation" aria-label="常用功能">${tabs.map(key=>`<a href="#${role}/${key}" ${page===key?'aria-current="page"':''}>${icon(pages[key][1],22)}${names[key]}${key==='cart'?`<b id="cartBadge">${Object.keys(cart).length||''}</b>`:''}</a>`).join('')}
 ${role==='school'?`<button data-act="menu" ${!tabs.includes(page)?'aria-current="page"':''}>${icon('menu',22)}更多</button>`:''}</div>`
}
