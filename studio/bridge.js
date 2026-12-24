if(document.documentElement)document.documentElement.dataset.mookReader='2';document.addEventListener('DOMContentLoaded',()=>document.documentElement.dataset.mookReader='2')
window.addEventListener('message',async e=>{
if(e.source!==window||e.origin!==location.origin||e.data?.kind!=='mook-read'||typeof e.data.url!=='string')return
let {url,id,task}=e.data
if(!["feed","image","read"].includes(task))return
if(task==='image'?!/^https:\/\/(?:(?:images|media|gumlet)\.assettype\.com|images\.quintype\.com|(?:www\.|marathi\.|en\.)?themooknayak\.com)\//.test(url):!/^https:\/\/(?:(?:www|en|marathi)\.)?themooknayak\.com\//.test(url))return
let result=null
try{result=await chrome.runtime.sendMessage({type:task,url})}catch{}
window.postMessage({kind:'mook-result',id,result},location.origin)
})
