/* Static hero. Motion belongs to the product journey below. */
window.vertexMountHandoff = () => {
  const hero=document.querySelector('[data-handoff-hero]');
  if(hero)hero.dataset.heroState='static';
};
