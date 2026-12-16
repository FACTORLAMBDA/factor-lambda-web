const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('C:/Users/RubénHernándezMurill/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{let bs;const root=path.resolve('outputs'),server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(file,(e,data)=>{if(e)return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json','.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg','.woff2':'font/woff2'}[path.extname(file)])||'application/octet-stream');res.end(data);});});
try{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;bs=await chromium.launchServer({channel:'msedge',headless:true});const browser=await chromium.connect(bs.wsEndpoint());
console.log('Browser connected');
for(const width of [320,390,1440]){
 console.log('Checking width',width);
 const page=await browser.newPage({viewport:{width,height:1000},reducedMotion:'no-preference'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());await page.goto(base+'/index.html',{waitUntil:'domcontentloaded'});
 console.log('Page loaded');await page.locator('#resenas[data-ready=true]').waitFor({timeout:15000});console.log('Reviews ready');await page.evaluate(()=>document.documentElement.style.setProperty('scroll-behavior','auto','important'));
 assert.deepEqual(await page.locator('main>section').evaluateAll(nodes=>nodes.map(n=>n.id).filter(id=>['noticias','resenas','calendario'].includes(id))),['noticias','resenas','calendario']);
 assert.equal(await page.locator('#resenas select').count(),0);assert.equal(await page.locator('.google-review:not([inert])').count(),6);
 assert.equal(await page.locator('.google-review [aria-label="1 de 5 estrellas"]').count(),0);
 await page.waitForTimeout(8500);await page.locator('#resenas').evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));await page.mouse.move(1,1);await page.waitForTimeout(500);
 const x=await page.locator('.reviews-viewport').evaluate(e=>e.scrollLeft);await page.waitForTimeout(900);const y=await page.locator('.reviews-viewport').evaluate(e=>e.scrollLeft);if(y<=x)console.log(await page.locator('.reviews-viewport').evaluate(e=>({x:e.scrollLeft,rect:e.getBoundingClientRect().toJSON(),active:document.activeElement?.outerHTML,hidden:document.hidden})));assert.ok(y>x,'autoplay moves from right to left');
 await page.getByRole('button',{name:'Pausar movimiento',exact:true}).click();await page.getByRole('button',{name:'Opinión siguiente',exact:true}).click();await page.waitForTimeout(700);
 const next=await page.locator('.reviews-viewport').evaluate(e=>e.scrollLeft);assert.ok(next>100);
 await page.getByRole('button',{name:'Opinión anterior',exact:true}).click();await page.waitForTimeout(700);assert.ok(await page.locator('.reviews-viewport').evaluate(e=>e.scrollLeft)<next);
 for(const selector of ['.gallery img','.news-card img']){const sizes=await page.locator(selector).evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {w:r.width,h:r.height,fit:getComputedStyle(n).objectFit};}));assert.ok(sizes.length);for(const s of sizes){assert.ok(Math.abs(s.w-s.h)<2);assert.equal(s.fit,'contain');assert.ok(Math.abs(s.w-sizes[0].w)<2);}}
 if(!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))console.log(await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,items:[...document.querySelectorAll('body *')].map(e=>({tag:e.tagName,cls:e.className,w:e.getBoundingClientRect().width,right:e.getBoundingClientRect().right})).filter(e=>e.right>innerWidth+2&&e.w>0).slice(0,20)})));
 if(width===320)console.log(await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>!e.closest('#resenas')).map(e=>({tag:e.tagName,cls:e.className,right:e.getBoundingClientRect().right})).filter(e=>e.right>innerWidth+2).slice(0,20)));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal page overflow');await page.screenshot({path:'output/reviews-'+width+'.png'});
 await page.locator('#galeria').evaluate(e=>e.scrollIntoView({behavior:'instant',block:'start'}));await page.waitForTimeout(300);await page.screenshot({path:'output/square-gallery-'+width+'.png'});
 assert.deepEqual(errors,[]);await page.goto(base+'/proyectos.html',{waitUntil:'domcontentloaded'});
 const projectSizes=await page.locator('.project-media').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return [r.width,r.height];}));assert.ok(projectSizes.length);for(const [w,h] of projectSizes)assert.ok(Math.abs(w-h)<2);
 await page.close();
}
const reduced=await browser.newPage({reducedMotion:'reduce'});await reduced.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());await reduced.goto(base+'/index.html',{waitUntil:'domcontentloaded'});await reduced.locator('#resenas[data-ready=true]').waitFor();assert.equal(await reduced.getByRole('button',{name:'Reanudar movimiento',exact:true}).getAttribute('aria-pressed'),'true');await reduced.close();
console.log('PASS real review excerpts/ratings, project-review-repro order, autoplay right-to-left, pause, dropdown, arrows, reduced motion, square uncropped photos and responsive widths 320/390/1440');
}finally{await bs?.kill();server.closeAllConnections();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
