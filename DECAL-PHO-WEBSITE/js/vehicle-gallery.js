(() => {
  'use strict';

  const entries = window.VEHICLE_GALLERY || [];
  const grid = document.getElementById('galleryGrid');
  const text = (tag, value) => {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
  };

  function image(src, alt, eager = false) {
    const node = document.createElement('img');
    node.src = src;
    node.alt = alt;
    node.loading = eager ? 'eager' : 'lazy';
    return node;
  }

  function httpsUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' ? url : null;
    } catch {
      return null;
    }
  }

  if (grid) {
    for (const entry of entries) {
      const card = document.createElement('a');
      card.className = 'vehicle-gallery-card';
      card.href = 'gallery-detail.html?id=' + encodeURIComponent(entry.id);
      if (entry.photos[0]) card.append(image(entry.photos[0], ''));
      card.append(text('h3', entry.name));
      grid.append(card);
    }
    if (!entries.length) grid.append(text('p', 'Thư viện đang được cập nhật.'));
    return;
  }

  const entry = entries.find(item => item.id === new URLSearchParams(location.search).get('id'));
  const title = document.getElementById('vehicleTitle');
  if (entry) {
    title.textContent = entry.name;
    document.title = entry.name + ' | Triển Chiêu DECAL';
    document.getElementById('vehicleDescription').textContent = entry.description;
    document.getElementById('vehiclePhotos').append(...entry.photos.map((src, i) => image(src, entry.name + ' · Ảnh ' + (i + 1), i === 0)));
    if (entry.video) renderVideo(entry.video);
  } else {
    title.textContent = 'Không tìm thấy mẫu xe';
  }

  function renderVideo(value) {
    const section = document.getElementById('vehicleVideo');
    const url = httpsUrl(value);
    const youtube = url && (url.hostname === 'youtu.be' ? url.pathname.slice(1) :
      ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname) ?
        url.searchParams.get('v') || url.pathname.match(/^\/shorts\/([\w-]+)$/)?.[1] : '');
    section.append(text('h2', 'Video thi công'));
    if (youtube && /^[\w-]{11}$/.test(youtube)) {
      const player = document.createElement('iframe');
      player.src = 'https://www.youtube-nocookie.com/embed/' + youtube;
      player.title = 'Video thi công ' + entry.name;
      player.loading = 'lazy';
      player.allowFullscreen = true;
      section.append(player);
    } else if (value.startsWith('assets/videos/gallery/') || /\.(mp4|m4v|webm|mov)$/i.test(url?.pathname || '')) {
      const player = document.createElement('video');
      player.src = value;
      player.controls = true;
      player.playsInline = true;
      player.preload = 'metadata';
      section.append(player);
      addLink(section, 'Mở tệp video', value);
    } else if (url) {
      addLink(section, 'Xem video', url.href);
    }
  }

  function addLink(parent, label, href) {
    if (!href) return;
    const link = text('a', label);
    link.href = href;
    parent.append(link);
  }

  const contact = window.DECAL_CONTACT || {};
  const address = document.getElementById('vehicleAddress');
  address.hidden = !contact.address;
  if (contact.address) address.textContent = 'Địa chỉ: ' + contact.address;
  const links = document.getElementById('vehicleContactLinks');
  if (/^\+?\d{9,15}$/.test(contact.phone || '')) addLink(links, 'Gọi ' + contact.phone, 'tel:' + contact.phone);
  addLink(links, 'Nhắn Zalo', httpsUrl(contact.zaloUrl)?.href);
  addLink(links, 'Nhắn Messenger', httpsUrl(contact.messengerUrl)?.href);
  if (/^[^\s@?#<>]+@[^\s@?#<>]+\.[^\s@?#<>]+$/.test(contact.email || '')) addLink(links, contact.email, 'mailto:' + encodeURIComponent(contact.email));
})();

for (const element of document.querySelectorAll('[data-site-image]')) {
  const path = window.SITE_IMAGES?.[element.dataset.siteImage];
  if (!/^assets\/images\/site\/[\w-]+\.webp$/.test(path || '')) continue;
  if (element instanceof HTMLImageElement) element.src = path;
  else if (element.classList.contains('hero-slide')) element.style.setProperty('--hero-image', 'url("' + path + '")');
  else element.style.backgroundImage = 'linear-gradient(0deg, #0008, transparent), url("' + path + '")';
}
