'use strict'
const {randomBytes,createHash}=require('node:crypto')
const random=()=>randomBytes(24).toString('hex')
const ttl=5*60*1000
function config(){
  const origin=process.env.WECHAT_ORIGIN,appId=process.env.WECHAT_APP_ID,secret=process.env.WECHAT_APP_SECRET
  if(!origin&&!appId&&!secret)return null
  if(!/^https:\/\/[a-z0-9.-]+\.[a-z]+$/.test(origin)||!/^wx[a-z0-9]+$/i.test(appId)||!secret?.trim())
    throw Error('请完整配置 WECHAT_ORIGIN（HTTPS 域名，不带路径）、WECHAT_APP_ID、WECHAT_APP_SECRET')
  return {origin,host:new URL(origin).host,appId,secret}
}
function createWechat({settings,auth,json,check,body,state}){
  const flows=new Map()
  const cookie='__Host-harvest_wx'
  const getId=req=>(req.headers.cookie||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(cookie+'='))?.slice(cookie.length+1)
  function issue(req,res,flow){
    flows.delete(getId(req))
    const id=flow?random():''
    if(flow){
      for(const [key,x] of flows)if(x.until<=Date.now())flows.delete(key)
      if(flows.size>=5000)flows.delete(flows.keys().next().value)
      flows.set(id,{...flow,until:Date.now()+ttl})
    }
    res.setHeader('Set-Cookie',cookie+'='+id+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age='+(flow?300:0))
  }
  function redirect(res,target){
    res.writeHead(303,{Location:target,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'})
    res.end()
  }
  async function exchange(code){
    const endpoint=new URL('https://api.weixin.qq.com/sns/oauth2/access_token')
    endpoint.search=new URLSearchParams({appid:settings.appId,secret:settings.secret,code,grant_type:'authorization_code'})
    const response=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(9000)})
    if(!response.ok)throw Error('微信授权暂不可用')
    const result=await response.json()
    if(result.errcode||typeof result.openid!=='string'||!result.openid||!result.access_token)throw Error('授权无效')
    return createHash('sha256').update(settings.appId+':'+result.openid).digest('hex')
  }
  return async function wechat(req,res,url){
    const enabled=!!settings&&!!req.harvestHttps
    const route=url.pathname
    const id=getId(req),flow=flows.get(id)
    const valid=enabled&&flow&&flow.until>Date.now()
    if(route==='/api/wechat/status'&&req.method==='GET')
      return json(res,200,{enabled,pending:!!(valid&&flow.identity)})
    check(enabled,'微信登录尚未启用，请使用账号密码',403)
    if(route==='/wechat/start'&&req.method==='GET'){
      const nonce=random()
      issue(req,res,{nonce})
      const params=new URLSearchParams({appid:settings.appId,redirect_uri:settings.origin+'/wechat/callback',response_type:'code',scope:'snsapi_base',state:nonce})
      return redirect(res,'https://open.weixin.qq.com/connect/oauth2/authorize?'+params+'#wechat_redirect')
    }
    if(route==='/wechat/callback'&&req.method==='GET'){
      const code=url.searchParams.get('code')
      if(!valid||!flow.nonce||flow.nonce!==url.searchParams.get('state'))return redirect(res,'/?wx=failed')
      flows.delete(id)
      issue(req,res,null)
      if(!code||code.length>512)return redirect(res,'/?wx=failed')
      try{
        const identity=await exchange(code)
        if(auth.wechatLogin(req,res,identity))return redirect(res,'/?wx=success')
        issue(req,res,{identity})
        return redirect(res,'/?wx=bind')
      }catch(e){return redirect(res,e.status===403?'/?wx=disabled':'/?wx=failed')}
    }
    check(req.method==='POST'&&req.headers.origin===settings.origin,'请从登录页面操作',403)
    if(route==='/api/wechat/cancel'){
      issue(req,res,null)
      return json(res,200,{ok:true})
    }
    if(route==='/api/wechat/bind'){
      check(valid&&flow.identity,'微信授权已过期，请重新授权',409)
      const data=await body(req)
      const result=await auth.bindWechat(req,res,data,flow.identity,()=>{
        check(flows.get(id)===flow&&flow.until>Date.now(),'微信授权已过期，请重新授权',409)
        issue(req,res,null)
      })
      state().rev++
      return json(res,200,result)
    }
    check(false,'接口不存在',404)
  }
}
module.exports={config,createWechat}
