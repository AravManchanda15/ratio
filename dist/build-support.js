// Adapter for the original diary. The review branch already defines these helpers.
const exact=fmt
function hydrate(x){return x}
function goalsFor(){return S}
function isMeal(x){return x.type==='meal'&&Array.isArray(x.items)}
function provenance(x){return x.maker?'Label':x.archive||x.estimated?'Estimate':x.fdc?'USDA':x.brand?'Menu':'Saved'}
function recents(n){return S.log.slice(-n).reverse()}
function amountText(x){return exact(x.s)+' × '+(x.u||'serving')}
function validNumbers(root){return [...root.querySelectorAll('input')].every(el=>el.checkValidity())}
function ready(id){return [...$('#'+id).querySelectorAll('input')].every(el=>el.reportValidity())}
