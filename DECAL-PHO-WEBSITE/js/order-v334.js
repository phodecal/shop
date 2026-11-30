(() => {
  'use strict';

  const form = document.querySelector('#checkoutForm');
  const out = document.querySelector('#checkoutResult');
  const modal = document.querySelector('#checkoutModal');
  const button = form.querySelector('[type=submit]');
  const intent = form.elements.intent;
  const endpoint = window.DECAL_ORDER_ENDPOINT || '';
  const appsScript = Boolean(window.DECAL_CONTACT?.orderEndpoint);
  const order = window.DECAL_CONTACT?.order || {};
  const buyIntent = 'Mua sản phẩm';
  const bookingIntent = 'Đặt lịch thi công';
  const consultIntent = 'Yêu cầu tư vấn';
  let busy = false;
  let previousPayload = '';
  let requestId = '';

  form.elements.note.parentElement.firstChild.textContent = 'Ghi chú';
  const addressLabel = document.createElement('label');
  addressLabel.textContent = order.shippingAddress === 'required' ? 'Địa chỉ giao hàng' : 'Địa chỉ (nếu cần giao hàng)';
  const address = document.createElement('input');
  address.name = 'address';
  address.maxLength = 300;
  addressLabel.append(address);
  form.insertBefore(addressLabel, button);
  form.querySelector('.v331-note').textContent = order.orderInstructions ||
    'Cửa hàng dùng thông tin này để liên hệ xác nhận yêu cầu. Giá và lịch chỉ là dự kiến.';
  out.setAttribute('role', 'status');
  out.setAttribute('aria-live', 'polite');

  function selectIntent(value) {
    intent.value = value;
    intent.dispatchEvent(new Event('change'));
  }

  function openRequest(value) {
    selectIntent(value);
    modal.classList.add('show');
    document.querySelector('#overlay').classList.add('show');
    out.textContent = '';
    form.elements.name.focus();
  }

  const booking = document.querySelector('.v331-book');
  booking.onclick = () => openRequest(bookingIntent);
  if (order.bookingEnabled === false) {
    intent.querySelectorAll('option').forEach(option => {
      if (option.value === bookingIntent) option.remove();
    });
  }
  if (order.consultationEnabled !== false) {
    intent.add(new Option(consultIntent));
    const consult = booking.cloneNode(false);
    consult.textContent = 'Gửi yêu cầu tư vấn';
    consult.onclick = () => openRequest(consultIntent);
    booking.after(consult);
  }
  if (order.bookingEnabled === false) booking.remove();
  document.querySelector('#checkoutBtn').addEventListener('click', () => selectIntent(buyIntent));

  form.onsubmit = async event => {
    event.preventDefault();
    if (busy) return;

    const data = Object.fromEntries(new FormData(form));
    const items = Object.entries(cart).map(([id, qty]) => ({ id: Number(id), qty: Number(qty) }));
    if (data.intent === buyIntent && !items.length) {
      out.textContent = 'Vui lòng chọn sản phẩm.';
      return;
    }
    if (data.intent === buyIntent && order.shippingAddress === 'required' && !data.address?.trim()) {
      out.textContent = 'Vui lòng nhập địa chỉ giao hàng.';
      address.focus();
      return;
    }
    data.phone = data.phone.replace(/[ ()-]/g, '');
    if (!/^(0\d{9}|\+84\d{9})$/.test(data.phone)) {
      out.textContent = 'Vui lòng nhập số điện thoại Việt Nam hợp lệ.';
      return;
    }
    const payload = { ...data, items };
    const key = JSON.stringify(payload);
    if (key !== previousPayload) {
      previousPayload = key;
      requestId = crypto.randomUUID();
    }
    if (!endpoint.startsWith('https://')) {
      out.textContent = 'Chưa cấu hình máy chủ. Vui lòng liên hệ cửa hàng.';
      return;
    }

    busy = true;
    button.disabled = true;
    out.textContent = 'Đang gửi yêu cầu…';
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': appsScript ? 'text/plain;charset=UTF-8' : 'application/json' },
        body: JSON.stringify({ ...payload, id: requestId }),
        signal: AbortSignal.timeout(20000)
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error();
      out.textContent = 'Đã gửi thành công. Mã yêu cầu: ' + result.code + '. ' +
        (order.orderConfirmation || 'Cửa hàng sẽ liên hệ xác nhận.');
      if (data.intent === buyIntent) {
        for (const item of items) {
          if (cart[item.id] === item.qty) delete cart[item.id];
        }
        saveCart();
      }
      form.reset();
      previousPayload = '';
      requestId = '';
    } catch {
      out.textContent = 'Chưa xác nhận gửi thành công. Bạn có thể thử lại hoặc liên hệ cửa hàng. Thông tin đã nhập vẫn còn.';
    } finally {
      busy = false;
      button.disabled = false;
    }
  };
})();
