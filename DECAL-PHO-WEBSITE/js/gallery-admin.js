'use strict';

const galleryEntries = byId('gallery-entries');
const imageEntries = byId('site-image-entries');
const mediaUploads = new Map();
const mediaPreviews = new Map();
const siteImageSlots = [
  ['banner1', 'Ảnh bìa · Banner 1', 'assets/images/banners/vision.webp'],
  ['banner2', 'Banner 2', 'assets/images/banners/sh.webp'],
  ['banner3', 'Banner 3', 'assets/images/banners/wave.webp'],
  ['vision', 'Ảnh thẻ Vision', 'assets/images/banners/vision-card.webp'],
  ['sh', 'Ảnh thẻ SH', 'assets/images/banners/sh-card.webp'],
  ['wave', 'Ảnh thẻ Wave', 'assets/images/banners/wave-card.webp'],
  ['decal', 'Ảnh dịch vụ dán decal', 'assets/images/decals/feature-decal.svg'],
  ['led', 'Ảnh dịch vụ độ đèn', 'assets/images/led/feature-led.svg'],
  ['videoDecal', 'Ảnh bìa video dán decal', 'assets/images/products/v333/wrap-1.webp'],
  ['videoLed', 'Ảnh bìa video độ đèn', 'assets/images/products/v333/demi-1.webp']
];

function rememberMedia(blob, directory, extension) {
  const path = directory + crypto.randomUUID() + extension;
  mediaUploads.set(path, blob);
  mediaPreviews.set(path, URL.createObjectURL(blob));
  return path;
}

function forgetMedia(path) {
  if (mediaPreviews.has(path)) URL.revokeObjectURL(mediaPreviews.get(path));
  mediaPreviews.delete(path);
  mediaUploads.delete(path);
}

function mediaButton(label, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary';
  button.textContent = label;
  button.addEventListener('click', action);
  return button;
}

async function chooseMedia(input, action) {
  const files = Array.from(input.files);
  if (!files.length) return;
  setBusy(true);
  try {
    await action(files);
    setDirty(true);
    announce('Đã chọn tệp. Bấm Xuất bản để cập nhật.');
  } catch (error) {
    announce(error.message, true);
  } finally {
    input.value = '';
    setBusy(false);
  }
}

function addGalleryEntry(entry) {
  const row = byId('gallery-entry').content.firstElementChild.cloneNode(true);
  row.entry = { ...entry, photos: [...entry.photos] };
  const item = row.entry;
  const field = name => row.querySelector('[name=' + name + ']');
  const title = field('galleryTitle');
  title.value = item.name;
  field('galleryDescription').value = item.description;
  const link = field('galleryVideo');
  link.value = item.video.startsWith('https://') ? item.video : '';
  const photoList = row.querySelector('.gallery-photos');
  function renderPhotos() {
    photoList.replaceChildren();
    item.photos.forEach((path, index) => {
      const li = document.createElement('li');
      const img = document.createElement('img');
      img.src = mediaPreviews.get(path) || path;
      img.alt = index === 0 ? 'Ảnh bìa mẫu xe' : 'Ảnh mẫu xe';
      li.append(img);
      if (index > 0) li.append(mediaButton('Đặt làm bìa', () => {
        item.photos.unshift(...item.photos.splice(index, 1));
        setDirty(true);
        renderPhotos();
      }));
      li.append(mediaButton('Xóa ảnh', () => {
        item.photos.splice(index, 1);
        forgetMedia(path);
        setDirty(true);
        renderPhotos();
      }));
      photoList.append(li);
    });
  }
  const videoPreview = row.querySelector('.gallery-video-preview');
  function renderVideo() {
    videoPreview.replaceChildren();
    if (!item.video.startsWith('assets/videos/gallery/')) return;
    const video = document.createElement('video');
    video.controls = true;
    video.preload = 'metadata';
    video.src = mediaPreviews.get(item.video) || item.video;
    videoPreview.append(video, mediaButton('Gỡ video tải lên', () => {
      forgetMedia(item.video);
      item.video = '';
      setDirty(true);
      renderVideo();
    }));
  }
  const photos = field('galleryPhotos');
  photos.addEventListener('change', () => chooseMedia(photos, async files => {
    if (item.photos.length + files.length > 16) throw new Error('Mỗi mẫu có tối đa 16 ảnh.');
    const blobs = [];
    for (const file of files) blobs.push(await optimizePhoto(file));
    for (const blob of blobs) item.photos.push(rememberMedia(blob, 'assets/images/gallery/uploads/', '.webp'));
    renderPhotos();
  }));
  const videoFile = field('galleryVideoFile');
  videoFile.addEventListener('change', () => chooseMedia(videoFile, ([file]) => {
    if (file.type !== 'video/mp4' || file.size > 6 * 1024 * 1024) {
      throw new Error('Chọn video MP4 tối đa 6 MB hoặc dùng liên kết video.');
    }
    forgetMedia(item.video);
    item.video = rememberMedia(file, 'assets/videos/gallery/', '.mp4');
    link.value = '';
    renderVideo();
  }));
  link.addEventListener('input', () => {
    if (!link.value.trim() || !item.video.startsWith('assets/videos/gallery/')) return;
    forgetMedia(item.video);
    item.video = '';
    renderVideo();
  });
  row.querySelector('.remove').addEventListener('click', () => {
    if (!confirm('Xóa mẫu xe này khỏi thư viện khi xuất bản?')) return;
    for (const path of [...item.photos, item.video]) forgetMedia(path);
    row.remove();
    setDirty(true);
  });
  galleryEntries.append(row);
  renderPhotos();
  renderVideo();
  return title;
}

function loadSiteImages(values) {
  imageEntries.replaceChildren();
  for (const [key, label, fallback] of siteImageSlots) {
    const row = document.createElement('article');
    row.dataset.key = key;
    row.dataset.path = values[key] || '';
    const preview = document.createElement('img');
    preview.className = 'site-image-preview';
    preview.alt = label;
    preview.src = row.dataset.path || fallback;
    const field = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    field.append(label, input);
    input.addEventListener('change', () => chooseMedia(input, async ([file]) => {
      const blob = await optimizePhoto(file, key.startsWith('banner') ? 2200 : 1600);
      forgetMedia(row.dataset.path);
      row.dataset.path = rememberMedia(blob, 'assets/images/site/', '.webp');
      preview.src = mediaPreviews.get(row.dataset.path);
    }));
    const controls = document.createElement('div');
    controls.append(field, mediaButton('Khôi phục ảnh mặc định', () => {
      if (!row.dataset.path) return;
      forgetMedia(row.dataset.path);
      row.dataset.path = '';
      preview.src = fallback;
      setDirty(true);
    }));
    row.append(preview, controls);
    imageEntries.append(row);
  }
}

function collectGallery() {
  return Array.from(galleryEntries.children, row => {
    const name = row.querySelector('[name=galleryTitle]').value.trim();
    const description = row.querySelector('[name=galleryDescription]').value.trim();
    const videoLink = row.querySelector('[name=galleryVideo]').value.trim();
    if (!name || !row.entry.photos.length) throw new Error('Mỗi mẫu xe cần tên và ít nhất một ảnh.');
    if (videoLink && new URL(videoLink).protocol !== 'https:') throw new Error('Liên kết video cần dùng HTTPS.');
    const uploadedVideo = row.entry.video.startsWith('assets/videos/gallery/') ? row.entry.video : '';
    return { id: row.entry.id, name, description, photos: row.entry.photos, video: videoLink || uploadedVideo };
  });
}

function collectSiteImages() {
  return Object.fromEntries(Array.from(imageEntries.children)
    .filter(row => row.dataset.path)
    .map(row => [row.dataset.key, row.dataset.path]));
}

byId('gallery-add').addEventListener('click', () => {
  const title = addGalleryEntry({ id: crypto.randomUUID(), name: '', description: '', photos: [], video: '' });
  setDirty(true);
  title.focus();
});
