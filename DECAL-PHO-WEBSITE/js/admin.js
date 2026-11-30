'use strict';

const repository = 'phodecal/shop';
const branch = 'main';
const folder = 'DECAL-PHO-WEBSITE/';
const catalogPath = folder + 'js/products.js';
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
let dirty = false;

function announce(message, error = false) {
  status.textContent = message;
  status.toggleAttribute('data-error', error);
}

async function github(path, body) {
  const response = await fetch('https://api.github.com' + path, {
    method: body ? 'POST' : 'GET',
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
  const file = await github(repoPath + '/contents/' + catalogPath + '?ref=' + head);
  const bytes = Uint8Array.from(atob(file.content), char => char.charCodeAt(0));
  const source = new TextDecoder().decode(bytes);
  const match = source.match(/^const PRODUCTS = (\[[\s\S]*\]);\s*$/);
  if (!match) throw new Error('Không đọc được định dạng danh mục sản phẩm.');
  const items = JSON.parse(match[1]);
  return { head, source, items };
}

function addRow(product) {
  const row = byId('product').content.firstElementChild.cloneNode(true);
  row.product = product;
  for (const name of ['name', 'category', 'price', 'oldPrice', 'tag', 'desc']) {
    row.querySelector('[name=' + name + ']').value = product[name] ?? '';
  }
  const preview = row.querySelector('img');
  if (product.image) preview.src = product.image;
  row.querySelector('.remove').addEventListener('click', () => {
    if (!confirm('Xóa sản phẩm này khỏi danh mục khi xuất bản?')) return;
    releasePhoto(product.id);
    row.remove();
    dirty = true;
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
      dirty = true;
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

async function optimizePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) {
    throw new Error('Chọn ảnh JPG, PNG hoặc WebP tối đa 20 MB.');
  }
  let image;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error('Không mở được ảnh đã chọn.');
  }
  const ratio = Math.min(1, 1600 / Math.max(image.width, image.height));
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
    const { source, items } = await readCatalog();
    baseCatalog = source;
    items.forEach(addRow);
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

byId('add').addEventListener('click', () => {
  const random = crypto.getRandomValues(new Uint32Array(2));
  const id = (random[0] & 0xfffff) * 2 ** 32 + random[1] + 1000;
  const row = addRow({ id, category: 'led', image: '', price: '' });
  row.querySelector('[name=name]').focus();
  dirty = true;
});

byId('logout').addEventListener('click', () => {
  if (dirty && !confirm('Bỏ các thay đổi chưa xuất bản và ngắt kết nối?')) return;
  token = '';
  baseCatalog = '';
  dirty = false;
  for (const id of previews.keys()) releasePhoto(id);
  products.replaceChildren();
  editor.hidden = true;
  connect.hidden = false;
  announce('');
  tokenField.focus();
});

catalog.addEventListener('input', event => {
  if (event.target.name !== 'photo') dirty = true;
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

catalog.addEventListener('submit', async event => {
  event.preventDefault();
  if (!dirty) {
    announce('Danh mục chưa có thay đổi.');
    return;
  }
  setBusy(true);
  announce('Đang gửi danh mục và ảnh lên GitHub…');
  try {
    const items = collectProducts();
    const source = 'const PRODUCTS = ' + JSON.stringify(items, null, 2) + ';\n';
    const current = await readCatalog();
    // A retry after a response was lost can recognize the completed commit.
    if (current.source !== source) {
      if (current.source !== baseCatalog) {
        throw new Error('Danh mục đã thay đổi trên GitHub. Mở lại trang để lấy bản mới nhất.');
      }
      const additions = [{ path: catalogPath, contents: base64(new TextEncoder().encode(source)) }];
      for (const photo of photos.values()) {
        additions.push({ path: folder + photo.path, contents: base64(new Uint8Array(await photo.blob.arrayBuffer())) });
      }
      await github('/graphql', {
        query: 'mutation($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }',
        variables: {
          input: {
            branch: { repositoryNameWithOwner: repository, branchName: branch },
            message: { headline: 'Cập nhật danh mục DECAL PHỐ' },
            expectedHeadOid: current.head,
            fileChanges: { additions }
          }
        }
      });
    }
    baseCatalog = source;
    Array.from(products.children).forEach((row, index) => {
      row.product = items[index];
      photos.delete(row.product.id);
    });
    dirty = false;
    announce('Đã lưu trên GitHub. Bản mới sẽ hiển thị sau khi GitHub Pages triển khai.');
  } catch (error) {
    announce(error.message, true);
  } finally {
    setBusy(false);
  }
});
