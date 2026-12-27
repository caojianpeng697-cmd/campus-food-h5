if (parent === window || !parent.demoFetch) location.replace('./')
document.addEventListener('click', event => {
  if (event.target.closest('[data-act="logout"],[data-am],input[type=file]')) {
    event.preventDefault()
    event.stopImmediatePropagation()
    toast('演示不提供账号管理和上传。请用顶部工具栏切换身份。')
  }
},true)
