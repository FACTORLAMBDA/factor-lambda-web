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
      await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'domcontentloaded'});
      const credit=page.locator('body > footer > .fl-design-credit');
      await credit.waitFor();assert.equal(await credit.count(),1);
      assert.equal(await credit.locator('a').getAttribute('href'),'https://www.thextentstudio.com');
      await credit.locator('img').evaluate(e=>{e.loading='eager';return e.decode();});
      assert.ok(await credit.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;}));
      await page.waitForTimeout(3000);await credit.scrollIntoViewIfNeeded();
      await credit.screenshot({path:'output/design-credit-'+width+'.png'});
      await page.close();
    }
    console.log('PASS footer credit, logo and link at 320, 390 and 1440 pixels');
  }finally{await bs?.kill();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
