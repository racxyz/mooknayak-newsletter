function readStory(doc,base){
const clean=v=>typeof v==='string'?v.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim():''
const meta=(...keys)=>keys.map(k=>clean(doc.querySelector('meta[property="'+k+'"],meta[name="'+k+'"]')?.content)).find(Boolean)||''
let nodes=[]
for(let e of doc.querySelectorAll('script[type="application/ld+json"]'))try{let o=JSON.parse(e.textContent);nodes.push(...[o].flat().flatMap(x=>x?.['@graph']||x))}catch{}
let a=nodes.find(n=>/Article|BlogPosting|Reportage/i.test(n?.['@type']))||{}
let head=[a.headline,doc.querySelector('article h1,main h1')?.textContent,meta('og:title','twitter:title'),doc.querySelector('h1')?.textContent].map(clean).find(x=>x.length>9)||''
let desc=clean(a.description)||meta('og:description','description','twitter:description')
let body=[...doc.querySelectorAll('article p, [itemprop="articleBody"] p, [class*="story-content"] p, [class*="story-element"] p, main p')].map(p=>clean(p.textContent)).filter(p=>p.length>38&&!/subscribe|whatsapp channel|read also|यह भी पढ़ें|ये भी पढ़ें|विज्ञापन|डोनेट|advertisement/i.test(p))
if(!body.length)body=[...doc.querySelectorAll('p')].map(x=>clean(x.textContent)).filter(t=>t.length>72).slice(0,12)
let text=clean(a.articleBody)||Array.from(new Set(body)).join('\n')
if(!head||/please wait|just a moment|blocked|denied|not found|captcha|attention required|verifying|checking your browser|access restricted|enable javascript/i.test(head)||(!desc&&!text&&!a.headline&&!meta('og:image')))return null
let feeds=[...doc.querySelectorAll('link[rel="alternate"][type*="xml"]')].map(e=>{try{return new URL(e.getAttribute('href'),base).href}catch{return ''}})
let images=[meta('og:image:url'),doc.querySelector('link[rel="image_src"]')?.getAttribute('href'),meta('og:image:secure_url','og:image','twitter:image','twitter:image:src'),...[a.image].flat().map(x=>x?.url||x?.contentUrl||x)]
for(let im of [...doc.querySelectorAll('article img,figure img,main img,[class*="hero"] img')].slice(0,6)){images.push(im.currentSrc,im.getAttribute('data-src'),im.getAttribute('data-original'),im.getAttribute('data-lazy-src'),im.getAttribute('src'),im.getAttribute('srcset')?.split(',').pop()?.trim().split(' ')[0])}
images=images.filter(v=>typeof v==='string'&&v&&!/^data:|logo|favicon|avatar|placeholder/i.test(v)).map(v=>{try{return new URL(v,base).href}catch{return ''}}).filter(v=>/^https:\/\//.test(v))
return {feeds,head:head.replace(/\s+[|–-]\s+(?:The Mooknayak|द मूकनायक).*$/i,'').slice(0,280),text:text.slice(0,16000),desc:desc.slice(0,700),images:[...new Set(images)].slice(0,5)}
}
// TextRank scores full sentences. No invented facts or isolated numbers.
function rankedSummary(article){
let sent=[...new Set((article.text||'').split(/(?<=[।!?])\s*|(?<=\.)\s+|\n/u).map(x=>x.trim()).filter(x=>x.length>28&&x.length<440&&!article.head.includes(x)))].slice(0,48)
if(!sent.length)return article.desc||article.text.slice(0,400)||article.head
const terms=s=>new Set((s.toLowerCase().match(/[\p{L}\p{M}\d]+/gu)||[]).filter(x=>x.length>2&&!/^(और|नहीं|हैं|में|लिए|द्वारा|हुआ|उन्होंने|किया|the|with|that|from|and|this|आणि|आहे|यांनी|असे)$/i.test(x)))
let words=sent.map(terms),titleWords=terms(article.head),sim=(a,b)=>[...a].filter(v=>b.has(v)).length/Math.sqrt((a.size||1)*(b.size||1)),mat=words.map((a,i)=>words.map((b,j)=>i===j?0:sim(a,b))),sum=mat.map(x=>x.reduce((a,b)=>a+b,0)||1),score=words.map(()=>1)
for(let t=0;t<14;t++)score=words.map((w,i)=>.15+.85*mat[i].reduce((s,v,j)=>s+v*score[j]/sum[j],0))
let order=score.map((v,i)=>[i,v+sim(words[i],titleWords)*2+1/(i+1)]).sort((a,b)=>b[1]-a[1]).map(v=>v[0])
let first=order[0],second=order.find(i=>i!==first&&mat[i][first]<.55&&sent[i].length+sent[first].length<390)
return [first,second].filter(Number.isInteger).sort((a,b)=>a-b).map(i=>sent[i]).join(' ')
}
