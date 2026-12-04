const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {chromium} = require('C:/Users/RubénHernándezMurill/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
  const root=path.resolve('outputs');
  const server=http.createServer((req,res)=>{
    const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
    if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
    fs.readFile(file,(error,data)=>{if(error)return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'}[path.extname(file)])||'application/octet-stream');res.end(data);});
  });
  let bs;
  try{
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    bs=await chromium.launchServer({channel:'msedge',headless:true});
    const browser=await chromium.connect(bs.wsEndpoint());
    for(const width of [320,390,1440]){
      const page=await browser.newPage({viewport:{width,height:900}});
      await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:')?route.continue():route.abort());
      await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'domcontentloaded'});
      const credit=page.locator('body > footer > .fl-design-credit');
      await credit.waitFor();assert.equal(await credit.count(),1);
      assert.equal(await page.locator('body > footer .fl-privacy-link a').getAttribute('href'),'/politica-de-privacidad.html');
      assert.match(await page.locator('.fl-site-hours').textContent(),/08:00h a 13:00h y de 14:00h a 17:00h/);
      assert.equal(await credit.locator('.fl-credit-logo').getAttribute('href'),'https://www.instagram.com/thextentstudio/');
      assert.equal(await credit.locator('.fl-credit-web').getAttribute('href'),'https://www.thextentstudio.com');
      await credit.locator('img').evaluate(e=>{e.loading='eager';return e.decode();});
      assert.ok(await credit.locator('img').evaluate(img=>{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d');x.drawImage(img,0,0);return x.getImageData(0,0,1,1).data[3]===0;}));
      assert.ok(await credit.evaluate(e=>{const label=e.querySelector(':scope > span').getBoundingClientRect(),img=e.querySelector('img').getBoundingClientRect(),url=e.querySelector('.fl-credit-web').getBoundingClientRect();return Math.abs(label.y+label.height/2-img.y-img.height/2)<2&&Math.abs(url.y+url.height/2-img.y-img.height/2)<2&&e.parentElement.lastElementChild===e;}));
      assert.ok(await credit.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;}));
      await page.waitForTimeout(3000);await credit.scrollIntoViewIfNeeded();
      await page.addStyleTag({content:'html{scroll-behavior:auto!important}'});
      await credit.scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
      await page.screenshot({path:'output/design-credit-'+width+'.png'});
      await page.close();
    }
    const legal=await browser.newPage({viewport:{width:390,height:900}});
    await legal.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:')?route.continue():route.abort());
    await legal.goto('http://127.0.0.1:'+server.address().port+'/politica-de-privacidad.html');
    assert.match(await legal.locator('main').textContent(),/FACTOR LAMBDA SL/);
    assert.match(await legal.locator('main').textContent(),/B67497925/);
    assert.ok(await legal.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await legal.close();
    console.log('PASS footer credit, logo and link at 320, 390 and 1440 pixels');
  }finally{await bs?.kill();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
