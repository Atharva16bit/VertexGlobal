/* Progressive enhancement: normal scrolling; no pinning or scroll interception. */
(() => {
  const root=document.querySelector('[data-product-journey]');
  if(!root)return;
  let mounted=false, mm=null;
  function mount(){
    if(mounted||!window.gsap||!window.ScrollTrigger)return;
    mounted=true;
    const gsap=window.gsap;
    gsap.registerPlugin(window.ScrollTrigger);
    mm=gsap.matchMedia();
    mm.add('(min-width: 901px) and (prefers-reduced-motion: no-preference)',()=>{
      const chapters=[...root.querySelectorAll('[data-journey-chapter]')];
      const images=[...root.querySelectorAll('[data-journey-image]')];
      const label=root.querySelector('[data-journey-label]');
      const triggers=[];
      let current=chapters[0].dataset.journeyChapter;
      root.classList.add('journey-enhanced');
      function activate(id){
        if(id===current)return;
        const target=images.find(img=>img.dataset.journeyImage===id);
        if(!target||!target.complete||!target.naturalWidth)return;
        current=id;
        label.textContent=chapters.find(c=>c.dataset.journeyChapter===id).querySelector('h3').textContent;
        images.forEach(img=>{
          gsap.to(img,{opacity:img===target?1:0,duration:.4,ease:'power1.out',overwrite:true});
        });
        chapters.forEach(ch=>ch.classList.toggle('is-active',ch.dataset.journeyChapter===id));
      }
      chapters[0].classList.add('is-active');
      chapters.forEach(ch=>{
        const id=ch.dataset.journeyChapter;
        triggers.push(ScrollTrigger.create({trigger:ch,start:'top 62%',end:'bottom 38%',onEnter:()=>activate(id),onEnterBack:()=>activate(id)}));
        const img=images.find(image=>image.dataset.journeyImage===id);
        const onLoad=()=>{const rect=ch.getBoundingClientRect();if(rect.top<innerHeight*.62&&rect.bottom>innerHeight*.38)activate(id);};
        img?.addEventListener('load',onLoad,{once:true});
        triggers.push({kill:()=>img?.removeEventListener('load',onLoad)});
      });
      return ()=>{
        triggers.forEach(trigger=>trigger.kill());
        gsap.killTweensOf(images);
        images.forEach(img=>img.style.removeProperty('opacity'));
        chapters.forEach(ch=>ch.classList.remove('is-active'));
        root.classList.remove('journey-enhanced');
        label.textContent='Onions';
      };
    });
  }
  const scripts=[...document.querySelectorAll('script[src*="/assets/vendor/"]')];
  scripts.forEach(script=>script.addEventListener('load',mount));
  mount();
  addEventListener('pagehide',()=>{mm?.revert();scripts.forEach(script=>script.removeEventListener('load',mount));},{once:true});
})();
