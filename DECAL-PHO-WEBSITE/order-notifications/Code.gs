const CATALOG_URL = 'https://raw.githubusercontent.com/phodecal/shop/main/DECAL-PHO-WEBSITE/js/products.js';
const INTENTS = ['Mua sản phẩm', 'Đặt lịch thi công', 'Yêu cầu tư vấn'];

function doGet() {
  const config = PropertiesService.getScriptProperties().getProperties();
  return json_({ service: 'decal-pho-orders', configured: validConfig_(config) });
}

function doPost(e) {
  if (!e || !e.postData || e.postData.length > 7500) return json_({ ok: false });
  let order;
  try {
    order = parseOrder_(JSON.parse(e.postData.contents));
  } catch (error) {
    return json_({ ok: false });
  }

  const properties = PropertiesService.getScriptProperties();
  const config = properties.getProperties();
  if (!validConfig_(config)) return json_({ ok: false });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return json_({ ok: false });
  try {
    const cache = CacheService.getScriptCache();
    const key = 'order:' + order.id;
    const code = 'DP-' + order.id.replace(/-/g, '').slice(0, 12).toUpperCase();
    const fingerprint = Utilities.base64Encode(Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256, JSON.stringify(order)
    ));
    const existing = cache.get(key);
    const state = existing ? JSON.parse(existing) : { fingerprint };
    if (state.fingerprint !== fingerprint) return json_({ ok: false });
    if (!existing) {
      const rateKey = 'rate:' + order.phone;
      const count = Number(cache.get(rateKey) || 0);
      if (count >= 5) return json_({ ok: false });
      cache.put(rateKey, String(count + 1), 600);
      cache.put(key, JSON.stringify(state), 21600);
    }

    if (!state.telegram || !state.email) {
      const message = message_(order, code);
      if (!state.telegram) {
        try {
          const response = UrlFetchApp.fetch('https://api.telegram.org/bot' + config.TELEGRAM_BOT_TOKEN + '/sendMessage', {
            method: 'post',
            contentType: 'application/json',
            payload: JSON.stringify({ chat_id: config.TELEGRAM_CHAT_ID, text: message }),
            muteHttpExceptions: true
          });
          state.telegram = response.getResponseCode() === 200 && JSON.parse(response.getContentText()).ok === true;
        } catch (error) {
          state.telegram = false;
        }
        cache.put(key, JSON.stringify(state), 21600);
      }
      if (!state.email) {
        try {
          MailApp.sendEmail(config.ORDER_EMAIL, '[Triển Chiêu DECAL] ' + order.intent + ' · ' + code, message);
          state.email = true;
        } catch (error) {
          state.email = false;
        }
        cache.put(key, JSON.stringify(state), 21600);
      }
    }
    return json_(state.telegram && state.email ? { ok: true, code } : { ok: false });
  } catch (error) {
    return json_({ ok: false });
  } finally {
    lock.releaseLock();
  }
}

function validConfig_(config) {
  return /^\d+:[A-Za-z0-9_-]+$/.test(config.TELEGRAM_BOT_TOKEN || '') &&
    /^-?\d+$/.test(config.TELEGRAM_CHAT_ID || '') &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.ORDER_EMAIL || '');
}

function parseOrder_(input) {
  const { id, intent, items } = input;
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id) || !INTENTS.includes(intent)) throw new Error();
  const field = (key, limit) => {
    const value = input[key] === undefined ? '' : input[key];
    if (typeof value !== 'string' || value.length > limit) throw new Error();
    return value.trim();
  };
  const order = {
    id, intent, name: field('name', 100), phone: field('phone', 18),
    vehicle: field('vehicle', 100), modelYear: field('modelYear', 50),
    date: field('date', 10), address: field('address', 300), note: field('note', 500)
  };
  if (!order.name || !order.vehicle || !/^(0\d{9}|\+84\d{9})$/.test(order.phone)) throw new Error();
  if (order.date && !/^\d{4}-\d{2}-\d{2}$/.test(order.date)) throw new Error();
  if (!Array.isArray(items) || items.length > 50 || (intent === INTENTS[0] && !items.length)) throw new Error();
  const seen = new Set();
  order.items = items.map(item => {
    if (!Number.isSafeInteger(item.id) || item.id < 1 || seen.has(item.id) ||
        !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 99) throw new Error();
    seen.add(item.id);
    return { id: item.id, qty: item.qty };
  });
  return order;
}

function message_(order, code) {
  const lines = [
    'Triển Chiêu DECAL · ' + code, 'Nhu cầu: ' + order.intent, 'Khách: ' + order.name,
    'Điện thoại: ' + order.phone, 'Dòng xe: ' + order.vehicle
  ];
  for (const [label, value] of [
    ['Đời xe', order.modelYear], ['Ngày mong muốn', order.date],
    ['Địa chỉ', order.address], ['Ghi chú', order.note]
  ]) {
    if (value) lines.push(label + ': ' + value);
  }
  if (order.items.length) {
    const cache = CacheService.getScriptCache();
    let source = cache.get('catalog');
    if (!source) {
      source = UrlFetchApp.fetch(CATALOG_URL).getContentText();
      if (source.length < 22000) cache.put('catalog', source, 60);
    }
    const match = source.match(/^const PRODUCTS = (\[[\s\S]*\]);\s*$/);
    if (!match) throw new Error();
    const lookup = new Map(JSON.parse(match[1]).map(product => [product.id, product]));
    lines.push('', 'Sản phẩm:');
    for (const item of order.items) {
      const product = lookup.get(item.id);
      lines.push((product ? product.name : 'Mã ' + item.id) + ' × ' + item.qty);
    }
  }
  const message = lines.join('\n');
  return message.length <= 4000 ? message : message.slice(0, 3980) + '\n…';
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

// Chạy trong trình chỉnh sửa Apps Script sau khi nhắn /start cho bot.
function showTelegramChatIds() {
  const token = PropertiesService.getScriptProperties().getProperty('TELEGRAM_BOT_TOKEN');
  if (!token) throw new Error('Thiếu TELEGRAM_BOT_TOKEN.');
  let updates;
  try {
    const response = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getUpdates', {
      muteHttpExceptions: true
    });
    updates = JSON.parse(response.getContentText());
  } catch (error) {
    throw new Error('Không đọc được cập nhật Telegram.');
  }
  if (!updates.ok) throw new Error('Kiểm tra token hoặc cấu hình webhook của bot.');
  const ids = new Set();
  for (const update of updates.result) {
    const chat = update.message && update.message.chat;
    if (chat) ids.add(String(chat.id));
  }
  console.log(ids.size ? Array.from(ids).join(', ') : 'Chưa có tin nhắn. Hãy nhắn /start cho bot.');
}

// Chạy trong trình chỉnh sửa để xác nhận cả hai kênh trước khi bật trên website.
function testNotifications() {
  const config = PropertiesService.getScriptProperties().getProperties();
  if (!config.TELEGRAM_BOT_TOKEN || !config.TELEGRAM_CHAT_ID || !config.ORDER_EMAIL) {
    throw new Error('Thiếu thông tin nhận thông báo trong Script properties.');
  }
  let telegramOk = false;
  try {
    const response = UrlFetchApp.fetch('https://api.telegram.org/bot' + config.TELEGRAM_BOT_TOKEN + '/sendMessage', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ chat_id: config.TELEGRAM_CHAT_ID, text: 'Triển Chiêu DECAL · Kiểm tra thông báo đặt hàng' }),
      muteHttpExceptions: true
    });
    telegramOk = response.getResponseCode() === 200 && JSON.parse(response.getContentText()).ok === true;
  } catch (error) {
    telegramOk = false;
  }
  MailApp.sendEmail(config.ORDER_EMAIL, '[Triển Chiêu DECAL] Kiểm tra thông báo', 'Bạn đã cấu hình kênh nhận đơn qua email.');
  console.log(telegramOk ? 'Đã gửi thử qua Telegram và email.' : 'Đã gửi email. Kiểm tra lại bot và chat ID Telegram.');
}
