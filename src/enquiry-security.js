/* Client-side UX validation only. A future API must independently validate inputs. */
window.vertexEnquirySecurity = Object.freeze({
  isQuantity(value) {
    if (typeof value !== 'string' || value.length > 30 || !/^\d+(?:\.\d{1,3})?$/.test(value)) return false;
    const quantity=Number(value);
    return Number.isFinite(quantity) && quantity>0 && quantity<=1e9;
  },
  isEmail(value) {
    if(typeof value!=='string'||value.length>150||/[\r\n]/.test(value))return false;
    const parts=value.trim().split('@');
    return parts.length===2 && parts[0].length>0 && parts[1].includes('.') &&
      parts[1].split('.').every(part=>part.length>0) && !/\s/.test(value.trim());
  },
  isUnit(category,value) {
    const product=(window.vertexCatalog||[]).find(p=>p.id===category);
    return Boolean(product&&product.units.includes(value));
  },
  escapeHTML(value) {
    return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  }
});
