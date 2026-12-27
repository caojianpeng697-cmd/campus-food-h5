'use strict'
// Real request handler, temporary data, no traffic to WeChat.
const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'harvest-wechat-'))
const origin='https://wx.example.test'
Object.assign(process.env,{DATA_FILE:path.join(dir,'state.json'),WECHAT_ORIGIN:origin,WECHAT_APP_ID:'wx123test',WECHAT_APP_SECRET:'test-only'})
const nativeFetch=global.fetch
let exchanges=0
global.fetch=async endpoint=>{
  assert.equal(endpoint.origin,'https://api.weixin.qq.com')
  assert.equal(endpoint.pathname,'/sns/oauth2/access_token')
  exchanges++
  const openid=endpoint.searchParams.get('code')
  return Response.json(openid==='bad'?{errcode:40029}:{openid,access_token:'mock-token'})
}
const {createServer}=require('../server')
let server,base
async function boot(){
  server=createServer()
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  base='http://127.0.0.1:'+server.address().port
}
async function close(){await new Promise(resolve=>server.close(resolve))}
function browser(){
 const cookies=new Map()
 async function req(route,payload,status=200){
  const method=payload?'POST':'GET'
  const headers={host:'wx.example.test','X-Forwarded-Proto':'https','Content-Type':'application/json',origin,
   cookie:[...cookies].map(([k,v])=>k+'='+v).join('; ')}
  const res=await new Promise((resolve,reject)=>{
   const r=require('node:http').request(base+route,{method,headers},resolve)
   r.on('error',reject)
   r.end(payload?JSON.stringify(payload):undefined)
  })
  let data=''
  for await(const chunk of res)data+=chunk
  assert.equal(res.statusCode,status,route.split('?')[0]+' '+res.statusCode)
  for(const c of res.headers['set-cookie']||[]){
    assert.ok(c.includes('Secure')&&c.includes('HttpOnly'))
    const [k,v]=c.split(';')[0].split('=')
    if(v)cookies.set(k,v)
    else cookies.delete(k)
  }
  return status===303?res.headers.location:JSON.parse(data)
 }
 async function oauth(code,result){
  const start=new URL(await req('/wechat/start',null,303))
  assert.equal(start.searchParams.get('scope'),'snsapi_base')
  assert.equal(start.searchParams.get('redirect_uri'),origin+'/wechat/callback')
  const route='/wechat/callback?state='+start.searchParams.get('state')+'&code='+code
  assert.equal(await browser().req(route,null,303),'/?wx=failed')
  assert.equal(await req(route,null,303),'/?wx='+result)
  assert.equal(await req(route,null,303),'/?wx=failed')
 }
 return {req,oauth}
}
async function run(){
 await boot()
 const rows=fs.readFileSync(path.join(dir,'登录账号.txt'),'utf8').trim().split(/\r?\n/).slice(1).map(x=>x.split('\t'))
 function credentials(role){
   const [username,password]=rows.find(x=>x[2]===role)
   return {username,password}
 }
 const admin=browser(),client=browser(),other=browser(),creds=credentials('merchant')
 assert.equal((await nativeFetch(base+'/api/wechat/status').then(r=>r.json())).enabled,false)
 await admin.req('/api/login',credentials('school'))
 await client.req('/api/wechat/bind',creds,409)
 await client.oauth('bad','failed')
 await client.oauth('one','bind')
 await client.req('/api/wechat/cancel',{})
 await client.req('/api/wechat/bind',creds,409)
 for(const [client,id] of [[browser(),'school'],[browser(),'supplier'],[browser(),'delivery']]){
   await client.oauth(id,'bind')
   assert.equal((await client.req('/api/wechat/bind',credentials(id))).user.role,id)
   await client.req('/api/logout',{})
   await client.oauth(id,'success')
   assert.equal((await client.req('/api/session')).user.role,id)
 }
 for(const [b,id] of [[client,'one'],[other,'two']]){
   await b.oauth(id,'bind')
   assert.equal((await b.req('/api/wechat/status')).pending,true)
   await b.req('/api/wechat/bind',{...creds,password:'wrong'},401)
   await b.req('/api/wechat/bind',{...creds,label:'伙伴'+id})
   await b.req('/api/wechat/bind',creds,409)
   await b.req('/api/logout',{})
   await b.oauth(id,'success')
   assert.equal((await b.req('/api/session')).user.username,creds.username)
 }
 const getLinks=async()=> (await admin.req('/api/accounts')).accounts.find(r=>r.username===creds.username).wechats
 const links=await getLinks()
 assert.equal(links.length,2)
 assert.ok(!JSON.stringify(links).includes('identity'))
 const unbind={type:'unbind',username:creds.username,bindingId:links[0].id}
 await other.req('/api/accounts',unbind,403)
 await admin.req('/api/accounts',unbind)
 await client.req('/api/session',null,401)
 await other.req('/api/session')
 await client.oauth('one','bind')
 await close()
 await boot()
 await admin.req('/api/login',credentials('school'))
 await other.oauth('two','success')
 const toggle={type:'toggle',username:creds.username,active:false}
 await admin.req('/api/accounts',toggle)
 await other.oauth('two','disabled')
 await admin.req('/api/accounts',{...toggle,active:true})
 await admin.req('/api/accounts',{type:'reset',username:creds.username})
 assert.equal((await getLinks()).length,0)
 await other.oauth('two','bind')
 console.log('PASS WeChat OAuth, all roles, multiple bindings, unlink, persistence, disable, reset, cancel, replay. Exchanges:',exchanges)
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
 if(server?.listening)await close()
 fs.rmSync(dir,{recursive:true,force:true})
})
