(() => {
  const root=document.getElementById('resenas');if(!root)return;
  const viewport=root.querySelector('.reviews-viewport'),track=root.querySelector('.reviews-track');
  const select=root.querySelector('select'),toggle=root.querySelector('[data-reviews-toggle]');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let paused=reduced.matches,hover=false,focus=false,visible=false,last=0,cycle=0,cards=[],fraction=0;
  function buttonState(){toggle.textContent=paused?'▶':'Ⅱ';toggle.title=paused?'Reanudar movimiento':'Pausar movimiento';toggle.setAttribute('aria-label',toggle.title);toggle.setAttribute('aria-pressed',String(paused));}
  function pause(){paused=true;buttonState();}
  toggle.onclick=()=>{paused=!paused;buttonState();};buttonState();
  viewport.addEventListener('pointerenter',()=>hover=true);viewport.addEventListener('pointerleave',()=>hover=false);
  viewport.addEventListener('pointerdown',pause);viewport.addEventListener('wheel',pause,{passive:true});
  root.addEventListener('focusin',()=>focus=true);root.addEventListener('focusout',event=>{focus=root.contains(event.relatedTarget);});
  function go(index){if(!cards.length)return;pause();const i=(index+cards.length)%cards.length;select.value=String(i);viewport.scrollTo({left:cards[i].offsetLeft-cards[0].offsetLeft,behavior:reduced.matches?'instant':'smooth'});}
  select.onchange=()=>go(Number(select.value));
  for(const [name,step] of [['previous',-1],['next',1]])root.querySelector('[data-reviews-'+name+']').onclick=()=>{
    const position=viewport.scrollLeft%cycle;let index=cards.reduce((best,c,i)=>Math.abs(c.offsetLeft-cards[0].offsetLeft-position)<Math.abs(cards[best].offsetLeft-cards[0].offsetLeft-position)?i:best,0);go(index+step);
  };
  viewport.addEventListener('keydown',event=>{if(event.key==='ArrowRight'||event.key==='ArrowLeft'){event.preventDefault();root.querySelector('[data-reviews-'+(event.key==='ArrowRight'?'next':'previous')+']').click();}});
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;last=0;}).observe(viewport);
  reduced.addEventListener('change',()=>{if(reduced.matches)pause();});
  function frame(now){if(last&&!paused&&!hover&&!focus&&visible&&!document.hidden&&cycle){fraction+=Math.min(now-last,100)*.032;const pixels=Math.floor(fraction);fraction-=pixels;viewport.scrollLeft+=pixels;if(viewport.scrollLeft>=cycle)viewport.scrollLeft-=cycle;}last=now;requestAnimationFrame(frame);}
  async function load(){try{
    const response=await fetch('/google-reviews.json');if(!response.ok)throw Error('reviews');const data=await response.json();
    for(const [index,review] of data.reviews.entries()){
      const card=document.createElement('article');card.className='google-review';
      const name=document.createElement('h3');name.textContent=review.author;
      const stars=document.createElement('span');stars.className='review-stars';stars.setAttribute('aria-label',review.rating+' de 5 estrellas');stars.textContent='★'.repeat(review.rating)+'☆'.repeat(5-review.rating);
      const quote=document.createElement('blockquote');quote.textContent=review.excerpt;
      const link=document.createElement('a');link.textContent='Leer en Google';link.href=data.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';
      card.append(name,stars,quote,link);track.append(card);
      const option=document.createElement('option');option.value=String(index);option.textContent=review.author;select.append(option);
    }
    cards=Array.from(track.children);
    for(const card of cards){const clone=card.cloneNode(true);clone.setAttribute('aria-hidden','true');clone.inert=true;track.append(clone);}
    const size=()=>{cycle=cards.length?(track.children[cards.length].offsetLeft-cards[0].offsetLeft):0;};size();new ResizeObserver(size).observe(viewport);
    root.querySelector('.reviews-note').textContent='Extractos de opiniones de Google · Consulta: 16/12/2026. La valoración corresponde al conjunto de la ficha.';
    select.disabled=false;root.querySelectorAll('button').forEach(button=>button.disabled=false);root.dataset.ready='true';requestAnimationFrame(frame);
  }catch{root.querySelector('.reviews-note').textContent='Consulta las opiniones en la ficha de Google.';}}
  load();
})();
