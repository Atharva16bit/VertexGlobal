(() => {
  const mount = () => window.vertexMountHandoff?.();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, {once:true});
  } else mount();
})();
