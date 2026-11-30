(() => {
  'use strict';

  const contact = window.DECAL_CONTACT;
  if (!contact) return;

  function safeLink(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' ? url.href : '';
    } catch {
      return '';
    }
  }

  function setLink(element, href) {
    element.hidden = !href;
    element.style.display = href ? '' : 'none';
    if (href) element.href = href;
    else element.removeAttribute('href');
  }

  const phone = /^\+?\d{9,15}$/.test(contact.phone) ? contact.phone : '';
  const tel = phone ? 'tel:' + phone : '';
  const zalo = safeLink(contact.zaloUrl);
  const messenger = safeLink(contact.messengerUrl);
  const address = document.getElementById('contactAddress');
  address.hidden = !contact.address;
  address.textContent = contact.address ? 'Địa chỉ: ' + contact.address : '';

  const call = document.getElementById('contactCall');
  setLink(call, tel);
  if (phone) call.textContent = 'GỌI NGAY · ' + phone;
  for (const id of ['bottomCall', 'bottomMessage']) {
    const link = document.getElementById(id);
    link.onclick = null;
    link.href = (id === 'bottomCall' ? tel : zalo || messenger) || '#contact';
  }

  setLink(document.getElementById('contactZalo'), zalo);
  setLink(document.getElementById('contactMessenger'), messenger);
  const email = document.getElementById('contactEmail');
  const addressEmail = /^[^\s@?#<>]+@[^\s@?#<>]+\.[^\s@?#<>]+$/.test(contact.email) ? contact.email : '';
  setLink(email, addressEmail ? 'mailto:' + encodeURIComponent(addressEmail) : '');
  email.textContent = addressEmail;
  for (const link of document.querySelectorAll('.dp36-links a')) {
    if (link.getAttribute('href')?.startsWith('tel:')) {
      if (/^\d/.test(link.textContent.trim())) link.textContent = phone;
      setLink(link, tel);
    }
    if (link.hostname === 'zalo.me') setLink(link, zalo);
  }
})();
