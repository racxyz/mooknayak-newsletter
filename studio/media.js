// Match only the requested article, never the first unrelated feed item.
function storyKey(value){
try{let u=new URL(value);if(!valid(u.href))return '';return u.hostname.replace(/^www\./,'')+decodeURIComponent(u.pathname).replace(/\/amp\/?$/,'').replace(/\/+$/,'')}catch{return ''}}
function xmlStory(raw,url){
if(!storyKey(url)||!raw||raw.length>8500000||/<!DOCTYPE|<!ENTITY/i.test(raw))return null
let xml=new DOMParser().parseFromString(raw,'application/xml')
if(xml.querySelector('parsererror'))return null
const nodes=(e,n)=>Array.from(e.getElementsByTagNameNS('*',n)),val=(e,n)=>nodes(e,n)[0]?.textContent.trim()||''
for(let item of ['item','entry','url'].flatMap(n=>nodes(xml,n))){
let links=nodes(item,'link').map(n=>n.getAttribute('href')||n.textContent.trim()).concat(val(item,'guid'),val(item,'loc'),val(item,'id'))
if(!links.some(l=>storyKey(l)===storyKey(url)))continue
let images=[],head=val(item,'title'),desc=val(item,'description')||val(item,'summary'),body=val(item,'encoded')||val(item,'content')
for(let name of ['content','enclosure','thumbnail','link','image']){
for(let el of nodes(item,name)){
let src=el.getAttribute('url')||el.getAttribute('href')||val(el,'loc')||val(el,'url')
if(!src||name==='link'&&el.getAttribute('rel')!=='enclosure'||/audio|video/.test(el.getAttribute('type')||el.getAttribute('medium')||''))continue
images.push(src)
}}
function parse(v){
let t=document.createElement('template');t.innerHTML=v
for(let im of t.content.querySelectorAll('img'))images.push(im.getAttribute('data-src')||im.getAttribute('src'))
for(let a of t.content.querySelectorAll('script,style'))a.remove()
return t.content.textContent.replace(/\s+/g,' ').trim()}
head=parse(head);desc=parse(desc);body=parse(body)
return {head:head.slice(0,280),desc:desc.slice(0,700),text:body.slice(0,16000),images:[...new Set(images.filter(Boolean).map(x=>{try{return new URL(x,url).href}catch{return ''}}).filter(s=>/^https:/.test(s)))],xml:true}
}
return null}
function feedsFor(url,extras=[]){
let root=new URL(url).origin,custom=get('xml-'+root,'')
return [...new Set([custom,...extras,root+'/rss',root+'/feed.xml',root+'/rss.xml',root+'/sitemap.xml'].filter(v=>valid(v)&&new URL(v).origin===root))].slice(0,6)}
async function fromXML(u,extras=[]){
let urls=feedsFor(u,extras)
for(let i=0;i<urls.length;i+=2){
let found=await Promise.all(urls.slice(i,i+2).map(async url=>{try{
if(!inExtension&&document.documentElement.dataset.mookReader){let res=await bridge(url,'feed');return xmlStory(res?.text,u)}
let r=await fetch(hosted?'/xml?url='+encodeURIComponent(url):url,{credentials:hosted?'same-origin':'omit',signal:AbortSignal.timeout(4500)})
if(!r.ok)return null
return xmlStory(await r.text(),u)
}catch{return null}}))
if(found.some(x=>x?.images?.length||x?.head))return found.find(x=>x?.images?.length)||found.find(x=>x?.head)}
return null}
function mergeFeed(a,x){
if(!x)return a
if(!a&&!x.head)return null
return {...x,...(a||{}),images:[...new Set([...x.images,...(a?.images||[])])],desc:a?.desc||x.desc,text:a?.text||x.text,xml:true}}
function photoPicker(){
return '<div class="drop"><label>फोटो चुनें या यहाँ छोड़ें<input type=file id="localPic" accept="image/*"></label><small>JPG, PNG, WebP, AVIF या कॉपी की गई तस्वीर पेस्ट करें।</small><img id="thumb" hidden alt="चुनी हुई फोटो"><div id=picinfo role=status></div></div>'}
let preparing=0
async function handlePhoto(f){
if(!f||!$('picinfo'))return
let id=++preparing,el=$('picinfo'),target=staged
el.textContent='फोटो तैयार हो रही है…'
let button=document.querySelector('[data-do=apply]');if(button)button.disabled=true
try{
if(f.size>45000000)throw Error('फोटो 45 एमबी से छोटी रखें।')
let src=URL.createObjectURL(f),im
try{im=await img(src)}finally{URL.revokeObjectURL(src)}
if(target!==staged||id!==preparing)return
let pic=compress(im,1800)
if(!pic.startsWith('data:image/'))throw Error()
if(target){
target.im=im;target.pic=pic;target.x=target.y=.5;target.zoom=1
if($('zoom'))$('zoom').value=1
$('thumb').src=pic;$('thumb').hidden=false
el.textContent='फोटो तैयार है · '+im.naturalWidth+' × '+im.naturalHeight;preview()
}else{
request++;d={...d,pic,x:.5,y:.5,zoom:1};dialog.close();await render();setProgress('फोटो पाँचों डिज़ाइन में लग गई है।')}
}catch(e){el.textContent=e.message?.includes('45')?e.message:'फोटो नहीं खुली। JPG, PNG या WebP फ़ाइल चुनें। HEIC को पहले JPG में बदलें।'}
finally{if(button&&id===preparing)button.disabled=false}}
document.addEventListener('change',e=>{if(e.target.id==='localPic')handlePhoto(e.target.files[0])})
document.addEventListener('dragover',e=>{if($('localPic'))e.preventDefault()})
document.addEventListener('drop',e=>{if($('localPic')){e.preventDefault();handlePhoto(e.dataTransfer.files[0])}})
document.addEventListener('paste',e=>{if($('localPic')&&e.clipboardData.files.length){e.preventDefault();handlePhoto(e.clipboardData.files[0])}})
actions.directPhoto=()=>{staged=null;modal('पाँचों डिज़ाइन की फोटो बदलें',photoPicker())}
actions.xml=()=>{
let url=$('url').value.trim()
modal('XML फ़ीड से खबर',field('खबर का पूरा लिंक','articleXml',url)+field('इस संस्करण का फ़ीड पता (वैकल्पिक)','feedUrl',valid(url)?get('xml-'+new URL(url).origin,''):'')+'<label>या सहेजी हुई XML, RSS या Atom फ़ाइल चुनें<input type=file id=feedFile accept=".xml,.rss,.atom,application/xml,text/xml"></label><small>सिर्फ़ इसी लेख का मिलान होगा। हर साइटमैप में फोटो या सार नहीं होता।</small>'+btn('readXML','खबर खोजें','search','primary')+'<div id=xmlMessage role=status></div>')}
actions.readXML=async()=>{
let u=$('articleXml').value.trim(),v=$('feedUrl').value.trim(),f=$('feedFile').files[0],el=$('xmlMessage')
if(!valid(u)||v&&(!valid(v)||new URL(v).origin!==new URL(u).origin)){el.textContent='खबर और फ़ीड एक ही संस्करण के HTTPS लिंक होने चाहिए।';return}
if(v)save('xml-'+new URL(u).origin,v)
el.textContent='XML में लेख खोज रहे हैं…'
let x=f?xmlStory(await f.text(),u):await fromXML(u)
if(!x){el.textContent='मिलती हुई खबर नहीं मिली या फ़ीड नहीं खुली। सही लिंक और XML जाँचें।';return}
let a=mergeFeed(storyKey(d.url)===storyKey(u)?{head:d.head,text:d.desc,desc:d.desc,images:[]}:null,x)
if(!a){el.textContent='इस साइटमैप में केवल लिंक है। शीर्षक वाली RSS फ़ीड चुनें।';return}
await extract(u,null,a)}

