'use strict'
const merchantPrefs=(()=>{
 let owner='',favorites=new Set(),filtered=false
 const key=()=> 'harvest.favorites.'+account
 function load(){
   if(owner!==account){
     owner=account
     filtered=false
     try{favorites=new Set(JSON.parse(localStorage.getItem(key())||'[]'))}
     catch{favorites=new Set()}
   }
   return favorites
 }
 const icon='<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8"><path d="M12 2 15 8.4 22 9.4 17 14.4 18.2 21.5 12 18.2 5.8 21.5 7 14.4 2 9.4 9 8.4Z"/></svg>'
 function card(p,html){
   const chosen=load().has(groupKey(p))
   return '<div class="favSlot">'+html+'<button type="button" class="favToggle" data-favorite="'+esc(p.id)+'" aria-label="收藏'+esc(p.name)+'" aria-pressed="'+chosen+'">'+icon+'</button></div>'
 }
 function filter(){
   load()
   return '<button type="button" class="favOnly" aria-pressed="'+filtered+'">'+icon+'仅看收藏</button>'
 }
 document.addEventListener('click',e=>{
   const btn=e.target.closest('.favToggle,.favOnly')
   if(!btn||role!=='merchant'||!['buy','product'].includes(page))return
   const list=load()
   if(btn.matches('.favOnly')){
     filtered=!filtered
     visibleCount=36
     render()
     return
   }
   const p=product(btn.dataset.favorite)
   if(!p)return
   const id=groupKey(p),on=!list.has(id)
   if(on)list.add(id)
   else list.delete(id)
   try{localStorage.setItem(key(),JSON.stringify([...list]))}
   catch{toast('浏览器存储不可用，收藏仅在本页有效')}
   if(filtered)render()
   else btn.setAttribute('aria-pressed',String(on))
 })
 window.addEventListener('storage',e=>{
   if(owner&&e.key==='harvest.favorites.'+owner){
     owner=''
     if(role==='merchant'&&page==='buy'&&!panel.open)render()
   }
 })
 return {card,filter,has:p=>load().has(groupKey(p)),reset(){filtered=false},visible(rows){const list=load();return !filtered||list.has(groupKey(rows[0]))}}
})()
function favCard(p,html){return merchantPrefs.card(p,html)}
function favFilter(){return merchantPrefs.filter()}
function resetFavFilter(){merchantPrefs.reset()}
function favVisible(rows){return merchantPrefs.visible(rows)}
function savedAddress(){
 try{return localStorage.getItem('harvest.address.'+account)||account}
 catch{return account}
}
function rememberAddress(value){
 if(!account||!value?.trim())return
 try{localStorage.setItem('harvest.address.'+account,value.trim())}catch{}
}
