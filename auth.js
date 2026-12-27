'use strict'

const fs = require('node:fs')
const path = require('node:path')
const {randomBytes, randomInt, scryptSync, timingSafeEqual} = require('node:crypto')
const derive = require('node:util').promisify(require('node:crypto').scrypt)

function generatePassword(){
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  return Array.from({length:14}, () => alphabet[randomInt(alphabet.length)]).join('')
}

function initialize(state, drivers, directory) {
  const file = path.join(directory, 'accounts.json')
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'))

  const list = path.join(directory, '登录账号.txt')
  const rows = ['username\tpassword\trole\taccount\tdriverId\t校区\t供货商']
  const accounts = []
  function add(role, username, account, driverId = '', campus = '', supplier = '') {
    const password = generatePassword()
    const salt = randomBytes(16).toString('hex')
    const hash = scryptSync(password, salt, 32).toString('hex')
    const user = {username, role, account}
    if (driverId) user.driverId = driverId
    accounts.push({user, salt, hash})
    rows.push([username,password,role,account,driverId,campus,supplier].join('\t'))
  }
  const numbered = (name, i) => name + String(i+1).padStart(2,'0')
  add('school', 'school', '后勤管理处')
  state.vendors.forEach((v,i) => add('supplier', numbered('supplier',i), v.name, '', '', v.name))
  state.stores.forEach((s,i) => add('merchant', numbered('merchant',i), s.name, '', s.campus))
  drivers.forEach((d,i) => add('delivery', numbered('driver',i), d.name, d.id, d.campus, d.supplier))

  fs.mkdirSync(directory, {recursive:true})
  // Only the local handoff file contains the initial passwords. Never regenerate it on restart.
  const options = {encoding:'utf8', flag:'wx', mode:0o600}
  fs.writeFileSync(list, rows.join('\r\n')+'\r\n', options)
  fs.writeFileSync(file, JSON.stringify(accounts,null,2), options)
  return accounts
}

module.exports = function createAuth({state,drivers,dataFile,check,json,isActive=()=>true,profile=user=>user}) {
  let accounts = initialize(state, drivers, path.dirname(dataFile))
  const sessions = new Map(), attempts = new Map()
  const accountFile=path.join(path.dirname(dataFile),'accounts.json')
  // The account file is the durable source for newly created bindings. Rebuild
  // missing entries on boot before serving requests, even after a sudden exit.
  const loginKey=name=>name.trim().normalize('NFKC').toLowerCase()
  function register(record,s){
    for(const link of record.user.stores||[]){
      if(!s.stores.some(v=>v.name===link.name))s.stores.push({...link,active:true})
    }
    const {user,campus,supplier,newEntity}=record
    if(user.role==='delivery'&&!drivers.some(d=>d.id===user.driverId)){
      drivers.push({id:user.driverId,name:user.account,campus,supplier})
    }
    if(!newEntity)return
    const merchant=user.role==='merchant'
    const list=merchant?s.stores:s.vendors
    if(!list.some(v=>v.name===user.account)){
      list.push({name:user.account,active:true,...(merchant?{campus}:{})})
    }
  }
  for(const row of accounts)register(row,state)
  function list(s){
    return accounts.filter(r=>r.user.role!=='school'||r.wechats?.length).map(({user,active,wechats=[]})=>{
      const driver=user.role==='delivery'?drivers.find(d=>d.id===user.driverId):null
      const store=user.role==='merchant'?s.stores.find(v=>v.name===user.account):null
      return {...profile(user),wechats:wechats.map(({id,label,createdAt})=>({id,label,createdAt})),active:active!==false,blocked:!isActive(user),
        campus:driver?.campus||store?.campus||'',
        supplier:driver?.supplier||(user.role==='supplier'?user.account:''),
        inTransit:driver?s.orders.filter(o=>o.driverId===driver.id&&o.status==='配送中').length:0}
    })
  }
  function persist(next){
    const tmp=accountFile+'.'+randomBytes(8).toString('hex')+'.tmp'
    try{
      fs.writeFileSync(tmp,JSON.stringify(next,null,2),{encoding:'utf8',flag:'wx',mode:0o600})
      fs.renameSync(tmp,accountFile)
    }finally{
      if(fs.existsSync(tmp))fs.unlinkSync(tmp)
    }
  }
  function manage(a,s){
    check(a&&['create','toggle','reset','unbind'].includes(a.type),'请选择账号操作')
    const username=typeof a.username==='string'?a.username.trim().toLowerCase():''
    check(/^[a-z0-9_.-]{3,32}$/.test(username)||(/^[\p{Script=Han}a-z0-9_.()（）\/ -]{2,60}$/u.test(username)&&/\p{Script=Han}/u.test(username)),'请输入有效的登录账号或商户名')
    const index=accounts.findIndex(r=>loginKey(r.user.username)===loginKey(username))
    const next=accounts.slice()
    let record,password
    if(a.type==='create'){
      check(index<0,'账号已存在，请换一个账号',409)
      const role=a.role,account=typeof a.account==='string'?a.account.trim():''
      check(['merchant','supplier','delivery'].includes(role),'请选择商户、供货商或配送员')
      check(account&&account.length<=60&&!/[<>&"'\x00-\x1f\x7f]/.test(account),'请填写有效的名称，最多 60 个字')
      const user={role,username,account}
      record={user,active:true}
      if(role==='delivery'){
        check(['东校区','西校区'].includes(a.campus),'请选择配送校区')
        check(s.vendors.some(v=>v.name===a.supplier&&v.active),'请选择已启用的供货商')
        record.campus=a.campus
        record.supplier=a.supplier
        user.driverId='driver-'+randomBytes(12).toString('hex')
      }else{
        const merchant=role==='merchant'
        const existing=(merchant?s.stores:s.vendors).find(v=>v.name===account)
        if(a.newEntity===true){
          check(!existing,'该名称已存在，请选择绑定已有单位',409)
          if(merchant){
            check(['东校区','西校区'].includes(a.campus),'请选择档口校区')
            record.campus=a.campus
          }
          record.newEntity=true
        }else{
          check(existing?.active,'请选择已启用的档口或供货商')
          if(merchant&&a.campus)check(a.campus===existing.campus,'档口所属校区不匹配')
        }
      }
      if(a.additionalStores!==undefined){
        check(role==='merchant'&&Array.isArray(a.additionalStores)&&a.additionalStores.length>0&&a.additionalStores.length<=20,'请检查绑定档口')
        user.stores=[{name:account,campus:record.campus||s.stores.find(v=>v.name===account).campus}]
        for(const link of a.additionalStores){
          const name=typeof link?.name==='string'?link.name.trim():''
          check(name&&name.length<=60&&!/[<>&"'\x00-\x1f\x7f]/.test(name)&&['东校区','西校区'].includes(link.campus),'请检查档口名称和校区')
          check(!user.stores.some(v=>v.name===name)&&!s.stores.some(v=>v.name===name),'附加档口已存在',409)
          user.stores.push({name,campus:link.campus})
        }
      }
      next.push(record)
    }else{
      check(index>=0,'账号不存在',404)
      check(a.type==='unbind'||accounts[index].user.role!=='school','不能在此修改学校管理员账号',403)
      record=next[index]={...accounts[index]}
    }
    if(a.type==='unbind'){
      const links=record.wechats||[]
      check(links.some(w=>w.id===a.bindingId),'该微信已解绑，请刷新',409)
      record.wechats=links.filter(w=>w.id!==a.bindingId)
    }else if(a.type==='toggle'){
      check(typeof a.active==='boolean','请选择账号状态')
      record.active=a.active
    }else{
      password=a.password==null||a.password===''?generatePassword():a.password
      check(typeof password==='string'&&password.length>=8&&password.length<=64&&password.trim()===password&&!/[\x00-\x1f]/.test(password),'密码需为 8 至 64 位，首尾不能有空格')
      record.wechats=[]
      record.salt=randomBytes(16).toString('hex')
      record.hash=scryptSync(password,record.salt,32).toString('hex')
    }
    persist(next)
    accounts=next
    register(record,s)
    for(const [key,item] of sessions)if(item.user.username===record.user.username&&(a.type!=='unbind'||item.bindingId===a.bindingId))sessions.delete(key)
    s.rev++
    return {accounts:list(s),...(password&&!a.password?{password}:{})}
  }
  const lifetime = 12*3600
  const name = req => 'harvest_' + req.socket.localPort
  const token = req => (req.headers.cookie || '').split(';').map(c => c.trim())
    .find(c => c.startsWith(name(req)+'='))?.slice(name(req).length+1)
  function cookie(req,res,value,seconds) {
    res.appendHeader('Set-Cookie',name(req)+'='+value+'; Max-Age='+seconds+'; Path=/; HttpOnly; SameSite=Strict'+(req.harvestHttps||req.socket.encrypted?'; Secure':''))
  }
  function current(req) {
    const key = token(req)
    const session = sessions.get(key)
    if (!session) return null
    if (session.expires > Date.now()) return session.user
    sessions.delete(key)
    return null
  }
  async function verify(req,input) {
    const now = Date.now(), ip = req.socket.remoteAddress
    for (const [key,item] of attempts) if (item.expires <= now) attempts.delete(key)
    for (const [key,item] of sessions) if (item.expires <= now) sessions.delete(key)
    const limit = attempts.get(ip) || {expires:now+60000,count:0}
    check(limit.count < 8,'尝试次数较多，请一分钟后重试',429)
    limit.count++
    attempts.set(ip,limit)
    const {username,password} = input || {}
    const message = '账号或密码错误'
    check(typeof username==='string' && username.length<=64 &&
      typeof password==='string' && password.length<=128,message,401)
    const record = accounts.find(a => loginKey(a.user.username)===loginKey(username))
    // Run the same password derivation for an unrecognized account.
    const {salt,hash} = record || accounts[0]
    const computed = await derive(password,salt,32)
    check(timingSafeEqual(computed,Buffer.from(hash,'hex')) && record,message,401)
    check(accounts.includes(record)&&record.active!==false&&isActive(record.user),'账号已停用，请联系学校',403)
    attempts.delete(ip)
    return record
  }
  function establish(req,res,record,bindingId){
    check(record.active!==false&&isActive(record.user),'账号已停用，请联系学校',403)
    for(const [key,item] of sessions)if(item.expires<=Date.now())sessions.delete(key)
    sessions.delete(token(req))
    const id = randomBytes(32).toString('hex')
    sessions.set(id,{user:record.user,bindingId,expires:Date.now()+lifetime*1000})
    cookie(req,res,id,lifetime)
    return {user:profile(record.user)}
  }
  async function login(req,res,input){
    return json(res,200,establish(req,res,await verify(req,input)))
  }
  const linked=identity=>accounts.find(r=>r.wechats?.some(w=>w.identity===identity))
  function wechatLogin(req,res,identity){
    const record=linked(identity)
    if(!record)return false
    const binding=record.wechats.find(w=>w.identity===identity)
    establish(req,res,record,binding.id)
    return true
  }
  async function bindWechat(req,res,input,identity,consume){
    const record=await verify(req,input)
    check(!linked(identity),'这个微信已绑定，请重新使用微信登录',409)
    const current=record.wechats||[]
    const label=typeof input.label==='string'?input.label.trim():''
    check(label.length<=20&&!/[<>]/.test(label),'请填写 20 字以内的备注')
    const binding={id:randomBytes(16).toString('hex'),identity,label:label||'微信 '+(current.length+1),createdAt:Date.now()}
    const updated={...record,wechats:[...current,binding]}
    const next=accounts.map(r=>r===record?updated:r)
    consume()
    persist(next)
    accounts=next
    return establish(req,res,updated,binding.id)
  }
  function logout(req,res) {
    sessions.delete(token(req))
    cookie(req,res,'',0)
    return json(res,200,{user:null})
  }
  return {login,logout,current,list,manage,wechatLogin,bindWechat}
}
