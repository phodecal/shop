(()=>{'use strict';
const f=document.querySelector('#checkoutForm'),m=document.querySelector('#checkoutModal'),out=document.querySelector('#checkoutResult');if(!f||!m||!out||!f.elements.intent||!f.elements.address)return;
const e=f.elements,b=f.querySelector('[type=submit]'),label=k=>e[k].closest('label');
const style=document.createElement('style');style.textContent=`#checkoutModal{color-scheme:dark;max-height:90vh;max-height:90dvh;overflow:auto;scrollbar-width:thin;scrollbar-color:#555 #18181b;padding:22px!important}#checkoutModal::-webkit-scrollbar{width:6px}#checkoutModal::-webkit-scrollbar-thumb{background:#555;border-radius:8px}#checkoutForm{display:grid!important;gap:10px!important}#checkoutForm label{display:grid;gap:5px;margin:0!important;font-size:13px}#checkoutForm input,#checkoutForm select,#checkoutForm textarea{margin:0!important;min-height:44px;font-size:16px!important;padding:10px!important;width:100%;box-sizing:border-box}#checkoutForm textarea{min-height:64px;resize:vertical}#checkoutForm [hidden]{display:none!important}#checkoutForm .v331-note{margin:0!important;font-size:12px;line-height:1.5}#checkoutForm button[type=submit]{min-height:48px;margin:0!important}#checkoutResult{overflow-wrap:anywhere;line-height:1.5;margin:8px 0 0!important}#checkoutResult[data-success=true]{color:#86efac}#checkoutModal h2{font-size:21px;margin:0 0 12px}@media(max-width:600px){#checkoutModal{padding:16px!important;max-height:88dvh;width:calc(100% - 24px)!important}}`;document.head.append(style);
const fields=['intent','name','phone','vehicle','modelYear','date','address','note'];for(const k of fields)f.insertBefore(label(k),b);const consent=f.querySelector('.v331-note');if(consent)f.insertBefore(consent,b);e.name.maxLength=100;e.vehicle.maxLength=100;e.modelYear.maxLength=50;e.note.maxLength=500;e.address.autocomplete='street-address';e.phone.type='tel';e.phone.removeAttribute('pattern');
const order=window.DECAL_CONTACT?.order||{};
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function sync() {
  const buy = e.intent.value === 'Mua sản phẩm';
  const book = e.intent.value === 'Đặt lịch thi công';
  const showAddress = buy && order.shippingAddress !== 'hidden';
  label('date').hidden = !book;
  e.date.disabled = !book;
  e.date.required = book && order.bookingDateRequired === true;
  e.date.min = today();
  label('address').hidden = !showAddress;
  e.address.disabled = !showAddress;
  e.address.required = showAddress && order.shippingAddress === 'required';
  if (!b.disabled) b.textContent = buy ? 'GỬI YÊU CẦU ĐẶT MUA' : book ? 'GỬI YÊU CẦU ĐẶT LỊCH' : 'GỬI YÊU CẦU TƯ VẤN';
}
e.intent.addEventListener('change',sync);f.addEventListener('reset',()=>queueMicrotask(sync));new MutationObserver(sync).observe(m,{attributes:true,attributeFilter:['class']});f.addEventListener('submit',ev=>{sync();if(!e.date.disabled&&e.date.value&&e.date.value<today()){ev.preventDefault();ev.stopImmediatePropagation();out.textContent='Vui lòng chọn ngày từ hôm nay trở đi.';e.date.focus();}},true);new MutationObserver(()=>{out.dataset.success=String(out.textContent.startsWith('Đã gửi thành công'));if(out.dataset.success==='true')out.scrollIntoView({block:'nearest'});}).observe(out,{childList:true,characterData:true,subtree:true});sync();
})();
