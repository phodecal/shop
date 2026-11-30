'use strict';

const repository = 'phodecal/shop';
const branch = 'main';
const folder = 'DECAL-PHO-WEBSITE/';
const catalogPath = folder + 'js/products.js';
const contactPath = folder + 'js/contact-v331.js';
const galleryPath = folder + 'js/gallery-data.js';
const siteImagesPath = folder + 'js/site-images.js';
let baseGallery = '';
let baseSiteImages = '';
const byId = id => document.getElementById(id);
const connect = byId('connect');
const editor = byId('editor');
const catalog = byId('catalog');
const products = byId('products');
const status = byId('status');
const tokenField = byId('token');
const photos = new Map();
const previews = new Map();
let token = '';
let baseCatalog = '';
let baseContact = '';
let savedEndpoint = '';
const settings = byId('contact-settings');
const orderSettings = byId('order-settings');
const endpointField = orderSettings.querySelector('[name=orderEndpoint]');
const orderStatus = byId('order-status');
const checkOrderButton = byId('check-order');
const endpointPattern = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
let endpointCheck;
const orderDefaults = {
  shippingAddress: 'optional',
  bookingDateRequired: false,
  bookingEnabled: true,
  consultationEnabled: true,
  orderInstructions: '',
  orderConfirmation: ''
};
const search = byId('product-search');
const contactFields = ['phone', 'address', 'email', 'zaloUrl', 'messengerUrl'];
let dirty = false;

const pages = new Map([
  ['cua-hang', settings],
  ['don-hang', orderSettings],
  ['san-pham', byId('product-settings')],
  ['thu-vien', byId('gallery-settings')],
  ['anh-giao-dien', byId('site-image-settings')]
]);
const pageLinks = editor.querySelectorAll('[data-page]');

function currentPage() {
  const route = location.hash.slice(1);
  if (pages.has(route)) return route;
  for (const [name, section] of pages) {
    if (section.id === route) return name;
  }
  return 'san-pham';
}

function showPage(page = currentPage(), scroll = false) {
  for (const [name, section] of pages) section.hidden = name !== page;
  for (const link of pageLinks) {
    if (link.dataset.page === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  byId('add').hidden = page !== 'san-pham';
  if (scroll && !editor.hidden) window.scrollTo(0, 0);
}

window.addEventListener('hashchange', () => showPage(currentPage(), true));
showPage();

function announce(message, error = false) {
  status.textContent = message;
  status.toggleAttribute('data-error', error);
}

async function github(path, body, method = body ? 'POST' : 'GET') {
  const response = await fetch('https://api.github.com' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      ...(body && { 'Content-Type': 'application/json' })
    },
    body: body && JSON.stringify(body),
    redirect: 'error',
    cache: 'no-store'
  });
  if (!response.ok) {
    throw new Error('GitHub trả về lỗi ' + response.status + '. Kiểm tra token và quyền truy cập kho.');
  }
  const result = await response.json();
  if (result.errors?.length) throw new Error(result.errors[0].message);
  return result;
}

async function readCatalog() {
  const repoPath = '/repos/' + repository;
  const ref = await github(repoPath + '/git/ref/heads/' + branch);
  const head = ref.object.sha;
  async function read(path) {
    const file = await github(repoPath + '/contents/' + path + '?ref=' + head);
    const bytes = Uint8Array.from(atob(file.content), char => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }
  const [source, contactSource, gallerySource, siteImagesSource] = await Promise.all([read(catalogPath), read(contactPath), read(galleryPath), read(siteImagesPath)]);
  const match = source.match(/^const PRODUCTS = (\[[\s\S]*\]);\s*$/);
  const contactMatch = contactSource.match(/^window\.DECAL_CONTACT = (\{[\s\S]*\});\s*$/);
  const galleryMatch = gallerySource.match(/^window\.VEHICLE_GALLERY = (\[[\s\S]*\]);\s*$/);
  const siteImagesMatch = siteImagesSource.match(/^window\.SITE_IMAGES = (\{[\s\S]*\});\s*$/);
  if (!match || !contactMatch || !galleryMatch || !siteImagesMatch) throw new Error('Không đọc được định dạng cấu hình cửa hàng.');
  return { head, source, items: JSON.parse(match[1]), contactSource, contact: JSON.parse(contactMatch[1]), gallerySource, gallery: JSON.parse(galleryMatch[1]), siteImagesSource, siteImages: JSON.parse(siteImagesMatch[1]) };
}

function setDirty(value) {
  dirty = value;
  byId('changes').textContent = value ? 'Có thay đổi chưa xuất bản' : 'Đã đồng bộ';
}

function filterProducts() {
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim();
  const query = normalize(search.value);
  let visible = 0;
  for (const row of products.children) {
    row.hidden = Boolean(query) && !normalize(row.querySelector('[name=name]').value).includes(query);
    if (!row.hidden) visible++;
  }
  byId('product-count').textContent = visible + ' / ' + products.children.length + ' sản phẩm';
}

function collectContact() {
  const contact = Object.fromEntries(contactFields.map(key => [key, settings.querySelector('[name=' + key + ']').value.trim()]));
  contact.phone = contact.phone.replace(/[ ().-]/g, '');
  if (!/^\+?\d{9,15}$/.test(contact.phone)) throw new Error('Nhập số điện thoại hợp lệ.');
  for (const key of ['zaloUrl', 'messengerUrl']) {
    if (contact[key] && !/^https:\/\//i.test(contact[key])) throw new Error('Liên kết Zalo và Messenger cần bắt đầu bằng https://.');
  }
  contact.orderEndpoint = endpointField.value.trim();
  if (contact.orderEndpoint && !endpointPattern.test(contact.orderEndpoint)) {
    throw new Error('Nhập URL triển khai Apps Script kết thúc bằng /exec.');
  }
  contact.order = {};
  for (const key of Object.keys(orderDefaults)) {
    const field = orderSettings.querySelector('[name=' + key + ']');
    contact.order[key] = field.type === 'checkbox' ? field.checked : field.value.trim();
  }
  return contact;
}

function refreshOrderStatus() {
  const endpoint = endpointField.value.trim();
  if (endpoint !== savedEndpoint) {
    orderStatus.textContent = 'URL đã thay đổi. Bấm Xuất bản để áp dụng lên cửa hàng.';
  } else if (endpoint) {
    orderStatus.textContent = 'Đã lưu URL. Kiểm tra kết nối hoặc gửi đơn thử từ cửa hàng.';
  } else {
    orderStatus.textContent = 'Chưa cấu hình gửi cả hai kênh. Cửa hàng đang dùng máy chủ nhận đơn cũ.';
  }
  checkOrderButton.disabled = !endpointPattern.test(endpoint) || orderSettings.disabled;
}

endpointField.addEventListener('input', () => {
  endpointCheck?.abort();
  refreshOrderStatus();
});

checkOrderButton.addEventListener('click', async () => {
  const endpoint = endpointField.value.trim();
  if (!endpointPattern.test(endpoint)) return;
  const check = new AbortController();
  endpointCheck = check;
  checkOrderButton.disabled = true;
  orderStatus.textContent = 'Đang kiểm tra URL…';
  try {
    const response = await fetch(endpoint, { signal: AbortSignal.any([check.signal, AbortSignal.timeout(12000)]), credentials: 'omit' });
    const result = await response.json();
    if (!response.ok || result.service !== 'decal-pho-orders') throw new Error();
    if (check.signal.aborted) return;
    orderStatus.textContent = result.configured === false
      ? 'Máy chủ phản hồi. Còn thiếu hoặc sai cấu hình Telegram hoặc Gmail trong Apps Script.'
      : 'Máy chủ phản hồi đúng. Hãy gửi đơn thử để xác nhận đã nhận ở cả Telegram và Gmail.';
    if (endpoint !== savedEndpoint) orderStatus.textContent += ' URL này chưa được xuất bản.';
  } catch {
    if (!check.signal.aborted) orderStatus.textContent = 'Chưa xác nhận được kết nối. Kiểm tra URL /exec và quyền truy cập Anyone.';
  } finally {
    if (endpointCheck === check) {
      endpointCheck = undefined;
      checkOrderButton.disabled = !endpointPattern.test(endpointField.value.trim()) || orderSettings.disabled;
    }
  }
});

function addRow(product) {
  const row = byId('product').content.firstElementChild.cloneNode(true);
  row.product = product;
  for (const name of ['name', 'category', 'price', 'oldPrice', 'tag', 'desc']) {
    row.querySelector('[name=' + name + ']').value = product[name] ?? '';
  }
  const preview = row.querySelector('img');
  if (product.image) preview.src = product.image;
  const photoNote = row.querySelector('.photo-note');
  photoNote.hidden = Boolean(product.customImage) || !product.image;
  row.querySelector('.remove').addEventListener('click', () => {
    if (!confirm('Xóa sản phẩm này khỏi danh mục khi xuất bản?')) return;
    releasePhoto(product.id);
    row.remove();
    filterProducts();
    setDirty(true);
    announce('Đã xóa khỏi bản chỉnh sửa. Bấm Xuất bản để cập nhật cửa hàng.');
  });
  row.querySelector('[name=photo]').addEventListener('change', async event => {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    setBusy(true);
    try {
      const blob = await optimizePhoto(file);
      releasePhoto(product.id);
      const url = URL.createObjectURL(blob);
      previews.set(product.id, url);
      photos.set(product.id, { blob, path: 'assets/images/products/uploads/' + crypto.randomUUID() + '.webp' });
      preview.src = url;
      photoNote.hidden = true;
      setDirty(true);
      announce('Đã chọn ảnh. Bấm Xuất bản để cập nhật cửa hàng.');
    } catch (error) {
      announce(error.message, true);
    } finally {
      input.value = '';
      setBusy(false);
    }
  });
  products.append(row);
  return row;
}

function releasePhoto(id) {
  const url = previews.get(id);
  if (url) URL.revokeObjectURL(url);
  previews.delete(id);
  photos.delete(id);
}

async function optimizePhoto(file, maxDimension = 1600) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) {
    throw new Error('Chọn ảnh JPG, PNG hoặc WebP tối đa 20 MB.');
  }
  let image;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error('Không mở được ảnh đã chọn.');
  }
  const ratio = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * ratio));
  canvas.height = Math.max(1, Math.round(image.height * ratio));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .84));
  if (blob?.type !== 'image/webp') throw new Error('Trình duyệt chưa hỗ trợ chuyển ảnh sang WebP.');
  return blob;
}

function setBusy(busy) {
  products.disabled = busy;
  galleryEntries.disabled = busy;
  imageEntries.disabled = busy;
  byId('gallery-add').disabled = busy;
  settings.disabled = busy;
  orderSettings.disabled = busy;
  checkOrderButton.disabled = busy || !endpointPattern.test(endpointField.value.trim());
  search.disabled = busy;
  for (const id of ['add', 'logout', 'publish']) byId(id).disabled = busy;
}

connect.addEventListener('submit', async event => {
  event.preventDefault();
  token = tokenField.value.trim();
  tokenField.value = '';
  const button = connect.querySelector('button');
  button.disabled = true;
  announce('Đang tải danh mục từ GitHub…');
  try {
    const { source, items, contactSource, contact, gallerySource, gallery, siteImagesSource, siteImages } = await readCatalog();
    baseCatalog = source;
    baseContact = contactSource;
    for (const key of contactFields) settings.querySelector('[name=' + key + ']').value = contact[key] || '';
    savedEndpoint = contact.orderEndpoint || '';
    endpointField.value = savedEndpoint;
    for (const [key, defaultValue] of Object.entries(orderDefaults)) {
      const field = orderSettings.querySelector('[name=' + key + ']');
      const value = contact.order?.[key] ?? defaultValue;
      if (field.type === 'checkbox') field.checked = value;
      else field.value = value;
    }
    refreshOrderStatus();
    items.forEach(addRow);
    baseGallery = gallerySource;
    baseSiteImages = siteImagesSource;
    gallery.forEach(addGalleryEntry);
    loadSiteImages(siteImages);
    filterProducts();
    showPage();
    editor.hidden = false;
    connect.hidden = true;
    announce('Đã tải ' + items.length + ' sản phẩm.');
  } catch (error) {
    token = '';
    announce(error.message, true);
  } finally {
    button.disabled = false;
  }
});

search.addEventListener('input', filterProducts);

byId('add').addEventListener('click', () => {
  search.value = '';
  const random = crypto.getRandomValues(new Uint32Array(2));
  const id = (random[0] & 0xfffff) * 2 ** 32 + random[1] + 1000;
  const row = addRow({ id, category: 'led', image: '', price: '' });
  filterProducts();
  row.querySelector('[name=name]').focus();
  setDirty(true);
});

byId('logout').addEventListener('click', () => {
  if (dirty && !confirm('Bỏ các thay đổi chưa xuất bản và ngắt kết nối?')) return;
  endpointCheck?.abort();
  token = '';
  baseCatalog = '';
  baseContact = '';
  savedEndpoint = '';
  search.value = '';
  setDirty(false);
  for (const id of previews.keys()) releasePhoto(id);
  products.replaceChildren();
  for (const path of mediaPreviews.keys()) forgetMedia(path);
  galleryEntries.replaceChildren();
  imageEntries.replaceChildren();
  editor.hidden = true;
  connect.hidden = false;
  announce('');
  tokenField.focus();
});

let revealingInvalidField = false;
catalog.addEventListener('invalid', event => {
  if (revealingInvalidField) return;
  revealingInvalidField = true;
  queueMicrotask(() => { revealingInvalidField = false; });

  const field = event.target;
  for (const [page, section] of pages) {
    if (!section.contains(field)) continue;
    if (currentPage() !== page) {
      history.replaceState(history.state, '', '#' + page);
      showPage(page);
    }
    if (field.closest('article')?.hidden) {
      search.value = '';
      filterProducts();
    }
    break;
  }
}, true);

catalog.addEventListener('input', event => {
  if (event.target === search || event.target.type === 'file') return;
  setDirty(true);
  if (event.target.name === 'name' && !search.value) filterProducts();
});

window.addEventListener('beforeunload', event => {
  if (dirty) event.preventDefault();
});

function collectProducts() {
  return Array.from(products.children, row => {
    const product = { ...row.product };
    const field = name => row.querySelector('[name=' + name + ']').value.trim();
    for (const name of ['name', 'category', 'tag', 'desc']) product[name] = field(name);
    for (const name of ['price', 'oldPrice']) product[name] = Number(field(name));
    if (!product.name) throw new Error('Nhập tên cho từng sản phẩm.');
    const pending = photos.get(product.id);
    if (pending) {
      product.image = pending.path;
      product.customImage = true;
    }
    if (!product.image) throw new Error('Chọn ảnh cho “' + product.name + '”.');
    return product;
  });
}

function base64(bytes) {
  let binary = '';
  for (let start = 0; start < bytes.length; start += 8192) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 8192));
  }
  return btoa(binary);
}

async function publishChanges(head, additions, uploads) {
  const message = 'Cập nhật cửa hàng Triển Chiêu DECAL';
  const total = uploads.reduce((sum, [, blob]) => sum + blob.size, 0);
  if (total > 40 * 1024 * 1024) {
    throw new Error('Tổng tệp mới vượt 40 MB. Xuất bản từng nhóm tệp nhỏ hơn.');
  }

  if (total <= 7 * 1024 * 1024) {
    for (const [path, blob] of uploads) {
      additions.push({ path: folder + path, contents: base64(new Uint8Array(await blob.arrayBuffer())) });
    }
    await github('/graphql', {
      query: 'mutation($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }',
      variables: {
        input: {
          branch: { repositoryNameWithOwner: repository, branchName: branch },
          message: { headline: message },
          expectedHeadOid: head,
          fileChanges: { additions }
        }
      }
    });
    return;
  }

  const git = '/repos/' + repository + '/git';
  const base = await github(git + '/commits/' + head);
  const asBlob = (path, value) => ({ path, mode: '100644', type: 'blob', ...value });
  const tree = additions.map(({ path, contents }) => asBlob(path, {
    content: new TextDecoder().decode(Uint8Array.from(atob(contents), character => character.charCodeAt(0)))
  }));
  for (const [index, [path, blob]] of uploads.entries()) {
    byId('changes').textContent = 'Đang tải tệp ' + (index + 1) + ' / ' + uploads.length;
    const result = await github(git + '/blobs', {
      content: base64(new Uint8Array(await blob.arrayBuffer())),
      encoding: 'base64'
    });
    tree.push(asBlob(folder + path, { sha: result.sha }));
  }

  byId('changes').textContent = 'Đang xuất bản…';
  const update = await github(git + '/trees', { base_tree: base.tree.sha, tree });
  const commit = await github(git + '/commits', { message, tree: update.sha, parents: [head] });
  const refPath = '/heads/' + branch;
  const latest = await github(git + '/ref' + refPath);
  if (latest.object.sha !== head) throw new Error('Dữ liệu trên GitHub vừa thay đổi. Hãy thử xuất bản lại.');
  await github(git + '/refs' + refPath, { sha: commit.sha, force: false }, 'PATCH');
}

catalog.addEventListener('submit', async event => {
  event.preventDefault();
  if (!dirty) {
    announce('Cửa hàng chưa có thay đổi.');
    return;
  }
  setBusy(true);
  announce('Đang gửi thay đổi lên GitHub…');
  try {
    const items = collectProducts();
    const source = 'const PRODUCTS = ' + JSON.stringify(items, null, 2) + ';\n';
    const contact = collectContact();
    const contactSource = 'window.DECAL_CONTACT = ' + JSON.stringify(contact, null, 2) + ';\n';
    const current = await readCatalog();
    const gallerySource = 'window.VEHICLE_GALLERY = ' + JSON.stringify(collectGallery(), null, 2) + ';\n';
    const siteImagesSource = 'window.SITE_IMAGES = ' + JSON.stringify(collectSiteImages(), null, 2) + ';\n';
    const files = [
      [catalogPath, source, current.source, baseCatalog],
      [contactPath, contactSource, current.contactSource, baseContact],
      [galleryPath, gallerySource, current.gallerySource, baseGallery],
      [siteImagesPath, siteImagesSource, current.siteImagesSource, baseSiteImages]
    ];
    // A retry after a response was lost can recognize the completed commit.
    if (files.some(([, value, previous]) => value !== previous)) {
      if (files.some(([, , previous, base]) => previous !== base)) {
        throw new Error('Dữ liệu đã thay đổi trên GitHub. Mở lại trang để lấy bản mới nhất.');
      }
      const additions = [];
      for (const [path, value, previous] of files) {
        if (value !== previous) additions.push({ path, contents: base64(new TextEncoder().encode(value)) });
      }
      const uploads = [...Array.from(photos.values(), photo => [photo.path, photo.blob]), ...mediaUploads];
      await publishChanges(current.head, additions, uploads);
    }
    baseCatalog = source;
    baseContact = contactSource;
    baseGallery = gallerySource;
    baseSiteImages = siteImagesSource;
    mediaUploads.clear();
    savedEndpoint = contact.orderEndpoint;
    refreshOrderStatus();
    Array.from(products.children).forEach((row, index) => {
      row.product = items[index];
      photos.delete(row.product.id);
    });
    setDirty(false);
    filterProducts();
    announce('Đã lưu trên GitHub. Bản mới sẽ hiển thị sau khi GitHub Pages triển khai.');
  } catch (error) {
    announce(error.message, true);
  } finally {
    setBusy(false);
    setDirty(dirty);
    status.scrollIntoView({ block: 'nearest' });
  }
});
