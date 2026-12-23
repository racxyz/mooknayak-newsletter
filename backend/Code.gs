/**
 * द मूकनायक न्यूज़लेटर: सर्वर (Google Apps Script)
 *
 * Project Settings > Script Properties में रखें:
 *   KIT_API_KEY      Kit की V4 API Key
 *   ADMIN_PASSWORD   पूरा अधिकार (कम से कम 12 अक्षर)
 *   EDITOR_PASSWORD  वैकल्पिक: अंक बनाना और टेस्ट, सबको भेजना नहीं
 *   TEST_EMAILS      वैकल्पिक: टेस्ट पाने वाले पते, कॉमा से अलग
 *
 * इस फ़ाइल में कोई पासवर्ड या Key न लिखें।
 */
const KIT_URL = 'https://api.kit.com/v4';
const SENDER_NAME = 'The Mooknayak';
const TZ = 'Asia/Kolkata';
const MAX_DRAFTS = 15;
const MAX_GROUP = 100; // सूची से चुनकर बनाए समूह में ज़्यादा से ज़्यादा इतने लोग
const MAX_DIRECT = 20; // एक बार में ज़्यादा से ज़्यादा इतने चुनिंदा पते
const EDITIONS = {
  hi: 'https://www.themooknayak.com/news_sitemap.xml',
  en: 'https://en.themooknayak.com/news_sitemap.xml',
  mr: 'https://marathi.themooknayak.com/news_sitemap.xml'
};

// हर काम के लिए कम से कम कौन सा अधिकार चाहिए
const ACTIONS = {
  status: ['editor', status_],
  latest: ['editor', function (a) { return latest_(a.edition); }],
  stories: ['editor', function (a) { return stories_(a.urls); }],
  audiences: ['editor', audiences_],
  drafts: ['editor', draftList_],
  draftGet: ['editor', function (a) { return draftGet_(a.id); }],
  draftSave: ['editor', function (a) { return draftSave_(a.issue, a.base); }],
  draftDelete: ['editor', function (a) { return draftDelete_(a.id); }],
  test: ['editor', function (a) { return test_(a.issue, a.to); }],
  kitDraft: ['editor', function (a) { return broadcast_(a.issue, null, null); }],
  history: ['editor', history_],
  stats: ['editor', function (a) { return stats_(a.id); }],
  autoGet: ['editor', autoGet_],
  autoSet: ['admin', autoSet_],
  send: ['admin', function (a) { return broadcast_(a.issue, a.sendAt, a.audience); }],
  direct: ['admin', function (a) { return direct_(a.issue, a.to); }],
  people: ['admin', function (a) { return people_(a.tag, a.after); }],
  makeGroup: ['admin', function (a) { return makeGroup_(a.name, a.ids); }],
  unschedule: ['admin', function (a) { return unschedule_(a.id); }]
};

/** एडिटर से एक बार Run करें, ताकि Google सारी अनुमतियाँ माँग ले। */
function setup() {
  const p = props_();
  const say = function (ok, text) { console.log((ok ? 'ठीक: ' : 'बाकी: ') + text); };
  say(String(p.getProperty('ADMIN_PASSWORD') || '').length >= 12, 'ADMIN_PASSWORD (कम से कम 12 अक्षर)');
  const s = status_({}, 'admin');
  say(s.connected, s.connected ? 'Kit जुड़ा है, सब्सक्राइबर: ' + s.subscribers : s.error);
  say(true, 'वेबसाइट से खबरें: ' + latest_('hi').length);
  say(true, 'आज बचे टेस्ट ईमेल: ' + MailApp.getRemainingDailyQuota());
  say(true, 'अपने आप ड्राफ़्ट के ट्रिगर: ' + ScriptApp.getProjectTriggers().length);
}

function doGet() {
  return ContentService.createTextOutput('न्यूज़लेटर सर्वर चालू है। डैशबोर्ड अपने GitHub Pages लिंक से खोलें।');
}

function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e.postData.contents);
    out = { ok: true, data: req.action === 'login' ? login_(req.password) : run_(req) };
  } catch (err) {
    out = { ok: false, error: String(err.message || err), auth: !!err.auth };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function run_(req) {
  const cache = CacheService.getScriptCache();
  const key = 'session_' + String(req.token || '').slice(0, 100);
  const role = req.token ? cache.get(key) : null;
  if (!role) { const x = new Error('लॉगिन का समय पूरा हो गया। दोबारा लॉगिन करें।'); x.auth = true; throw x; }
  const spec = Object.prototype.hasOwnProperty.call(ACTIONS, req.action) ? ACTIONS[req.action] : null;
  if (!spec) throw new Error('यह काम उपलब्ध नहीं है।');
  if (spec[0] === 'admin' && role !== 'admin') throw new Error('इसके लिए एडमिन पासवर्ड से लॉगिन करें।');
  cache.put(key, role, 21600);
  return spec[1](req.args || {}, role);
}

function login_(password) {
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('login_fails') || 0);
  if (fails >= 20) throw new Error('कई बार गलत पासवर्ड डाला गया। 10 मिनट बाद कोशिश करें।');
  const p = props_();
  const admin = p.getProperty('ADMIN_PASSWORD') || '';
  const editor = p.getProperty('EDITOR_PASSWORD') || '';
  if (admin.length < 12) throw new Error('Script Properties में ADMIN_PASSWORD रखें, कम से कम 12 अक्षर का।');
  if (editor && editor.length < 12) throw new Error('EDITOR_PASSWORD कम से कम 12 अक्षर का रखें।');
  const given = String(password || '');
  const role = given === admin ? 'admin' : editor && given === editor ? 'editor' : null;
  if (!role) {
    cache.put('login_fails', String(fails + 1), 600);
    Utilities.sleep(1000);
    throw new Error('पासवर्ड सही नहीं है।');
  }
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put('session_' + token, role, 21600);
  return { token: token, role: role };
}

function props_() { return PropertiesService.getScriptProperties(); }

function status_(a, role) {
  const out = { role: role, connected: false, subscribers: null, fresh: null, left: null, error: '', testEmails: testEmails_() };
  try {
    const s = kit_('get', '/account/growth_stats?starting=' + Utilities.formatDate(new Date(Date.now() - 30 * 864e5), TZ, 'yyyy-MM-dd')).stats || {};
    out.connected = true;
    if (typeof s.subscribers === 'number') out.subscribers = s.subscribers;
    if (typeof s.new_subscribers === 'number') out.fresh = s.new_subscribers;
    if (typeof s.cancellations === 'number') out.left = s.cancellations;
  } catch (e) { out.error = e.message; }
  return out;
}

/* ---------- खबरें ---------- */

function latest_(edition) {
  const url = Object.prototype.hasOwnProperty.call(EDITIONS, edition) ? EDITIONS[edition] : null;
  if (!url) throw new Error('यह संस्करण उपलब्ध नहीं है।');
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('वेबसाइट से खबरें नहीं मिलीं (कोड ' + res.getResponseCode() + ')।');
  return parseSitemap_(res.getContentText('UTF-8'));
}

function stories_(urls) {
  urls = (urls || []).slice(0, 12).map(function (u) { return String(u).trim(); });
  if (!urls.length) throw new Error('खबर का लिंक डालें।');
  urls.forEach(function (u) {
    if (!/^https:\/\/([a-z0-9-]+\.)*themooknayak\.com\//i.test(u)) throw new Error('themooknayak.com की खबर का पूरा लिंक डालें।');
  });
  const all = UrlFetchApp.fetchAll(urls.map(function (u) { return { url: u, muteHttpExceptions: true }; }));
  return all.map(function (res, i) {
    if (res.getResponseCode() !== 200) return { url: urls[i], error: 'खबर नहीं खुली (कोड ' + res.getResponseCode() + ')।' };
    const m = parseMeta_(res.getContentText('UTF-8'));
    return { url: urls[i], title: m['og:title'] || '', summary: m['og:description'] || m.description || '', image: m['og:image'] || '' };
  });
}

function parseSitemap_(xml) {
  const items = [];
  (xml.match(/<url>[\s\S]*?<\/url>/g) || []).forEach(function (block) {
    const pick = function (tag) {
      const m = block.match(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>'));
      return m ? decode_(m[1]) : '';
    };
    const title = pick('news:title'), url = pick('loc');
    if (title && url) items.push({ url: url, title: title, image: pick('image:loc'), date: pick('news:publication_date') });
  });
  items.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  return items.slice(0, 80);
}

function parseMeta_(html) {
  const out = {};
  (html.match(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) || []).forEach(function (tag) {
    const attr = function (name) {
      const m = tag.match(new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i'));
      return m ? decode_(m[1] !== undefined ? m[1] : m[2]) : '';
    };
    const key = attr('property') || attr('name');
    if (key && !out[key]) out[key] = attr('content');
  });
  return out;
}

function decode_(s) {
  return String(s)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, function (_, h) { return String.fromCodePoint(parseInt(h, 16)); })
    .replace(/&#(\d+);/g, function (_, d) { return String.fromCodePoint(Number(d)); })
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
}

/* ---------- टीम के ड्राफ़्ट ---------- */

function draftIndex_() { return JSON.parse(props_().getProperty('d_index') || '[]'); }

function draftList_() {
  return draftIndex_().sort(function (a, b) { return b.updated - a.updated; });
}

function draftGet_(id) {
  const meta = draftIndex_().filter(function (d) { return d.id === id; })[0];
  if (!meta) throw new Error('यह ड्राफ़्ट अब नहीं है।');
  let data = '';
  for (let i = 0; i < meta.parts; i++) data += props_().getProperty('d_' + id + '_' + i) || '';
  const blob = Utilities.newBlob(Utilities.base64Decode(data), 'application/x-gzip');
  return { issue: JSON.parse(Utilities.ungzip(blob).getDataAsString('UTF-8')), updated: meta.updated };
}

/** base: जिस समय का ड्राफ़्ट खोला था। बीच में किसी और ने बदला हो तो रोक देता है। */
function draftSave_(issue, base) {
  if (!issue || !/^[a-z0-9]{6,40}$/.test(issue.id || '')) throw new Error('ड्राफ़्ट की जानकारी अधूरी है।');
  return locked_(function () {
    const p = props_(), index = draftIndex_();
    const old = index.filter(function (d) { return d.id === issue.id; })[0];
    if (old && old.updated !== base) throw new Error('इस ड्राफ़्ट को इस बीच किसी और ने बदला है। "ड्राफ़्ट" से नया रूप खोलें, या "कॉपी बनाएँ" चुनें।');
    if (!old && index.length >= MAX_DRAFTS) throw new Error('अधिकतम ' + MAX_DRAFTS + ' ड्राफ़्ट रखे जा सकते हैं। कोई पुराना हटाएँ।');
    const zip = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(issue), 'application/json')).getBytes());
    const parts = zip.match(/[\s\S]{1,8000}/g);
    if (parts.length > 4) throw new Error('यह अंक बहुत बड़ा है। कुछ हिस्से हटाएँ।');
    const set = {};
    parts.forEach(function (x, i) { set['d_' + issue.id + '_' + i] = x; });
    p.setProperties(set);
    for (let i = parts.length; old && i < old.parts; i++) p.deleteProperty('d_' + issue.id + '_' + i);
    const meta = { id: issue.id, subject: String(issue.subject || '').slice(0, 100), updated: Date.now(), parts: parts.length, auto: !!issue.auto };
    p.setProperty('d_index', JSON.stringify(index.filter(function (d) { return d.id !== issue.id; }).concat(meta)));
    return { updated: meta.updated };
  });
}

function draftDelete_(id) {
  return locked_(function () {
    const p = props_(), index = draftIndex_();
    index.filter(function (d) { return d.id === id; }).forEach(function (d) {
      for (let i = 0; i < d.parts; i++) p.deleteProperty('d_' + id + '_' + i);
    });
    p.setProperty('d_index', JSON.stringify(index.filter(function (d) { return d.id !== id; })));
    return true;
  });
}

function locked_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ---------- अपने आप ड्राफ़्ट ---------- */

function autoGet_() { return JSON.parse(props_().getProperty('auto') || '{"on":false,"day":"daily","hour":7,"count":6}'); }

function autoSet_(a) {
  const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const c = { on: !!a.on, day: days.indexOf(a.day) >= 0 ? a.day : 'daily', hour: Math.min(23, Math.max(0, Number(a.hour) || 0)), count: Math.min(12, Math.max(3, Number(a.count) || 6)) };
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'autoDraft') ScriptApp.deleteTrigger(t); });
  if (c.on) {
    const t = ScriptApp.newTrigger('autoDraft').timeBased().inTimezone(TZ).atHour(c.hour);
    (c.day === 'daily' ? t.everyDays(1) : t.onWeekDay(ScriptApp.WeekDay[c.day])).create();
  }
  props_().setProperty('auto', JSON.stringify(c));
  return c;
}

/** ट्रिगर से चलता है। सिर्फ़ ड्राफ़्ट बनाता है, किसी सब्सक्राइबर को कुछ नहीं भेजता। */
function autoDraft() {
  const pickd = latest_('hi').slice(0, autoGet_().count);
  if (!pickd.length) return;
  const full = stories_(pickd.map(function (n) { return n.url; }));
  // पुराने अपने-आप बने ड्राफ़्ट में से ताज़ा दो ही रखें
  draftList_().filter(function (d) { return d.auto; }).slice(2).forEach(function (d) { draftDelete_(d.id); });
  const issue = {
    id: 'a' + Utilities.getUuid().replace(/-/g, '').slice(0, 16),
    auto: true, subject: pickd[0].title.slice(0, 150), preheader: pickd[1] ? pickd[1].title.slice(0, 150) : '',
    theme: 'navy', utm: true,
    blocks: [{ type: 'text', text: 'नमस्ते [नाम],\n\nआज की चुनिंदा खबरें यहाँ पढ़ें।' }].concat(pickd.map(function (n, i) {
      return { type: 'story', layout: i ? 'side' : 'lead', url: n.url, title: n.title, summary: full[i].summary || '', image: n.image || full[i].image || '' };
    }), [{ type: 'button', text: 'स्वतंत्र पत्रकारिता आपके साथ से चलती है। द मूकनायक से जुड़ें।', label: 'Join Membership', link: 'https://rzp.io/rzp/themooknayak-membership' }])
  };
  draftSave_(issue, null);
  MailApp.sendEmail(owner_(), 'न्यूज़लेटर का ड्राफ़्ट तैयार है', 'विषय: ' + issue.subject + '\n\nडैशबोर्ड में "ड्राफ़्ट" खोलकर जाँचें और भेजें।');
}

/* ---------- भेजना ---------- */

function owner_() { return Session.getEffectiveUser().getEmail(); }

function testEmails_() {
  const extra = (props_().getProperty('TEST_EMAILS') || '').split(',').map(function (x) { return x.trim(); }).filter(String);
  return [owner_()].concat(extra).filter(function (x, i, a) { return a.indexOf(x) === i; });
}

function test_(issue, to) {
  check_(issue);
  if (testEmails_().indexOf(to) < 0) throw new Error('टेस्ट सिर्फ़ सूची में रखे पतों पर जा सकता है।');
  MailApp.sendEmail({ to: to, name: SENDER_NAME, subject: '[टेस्ट] ' + issue.subject, body: 'यह न्यूज़लेटर HTML ईमेल में देखें।', htmlBody: issue.html });
  return to;
}

/**
 * चुनिंदा पतों पर सीधे Gmail से भेजता है, हर व्यक्ति को अलग ईमेल।
 * to: [{ email, name }]
 */
function direct_(issue, to) {
  check_(issue);
  const seen = {};
  const list = (Array.isArray(to) ? to : []).map(function (x) {
    return { email: String((x && x.email) || '').trim().toLowerCase(), name: String((x && x.name) || '').trim().slice(0, 40) };
  }).filter(function (x) { return !seen[x.email] && (seen[x.email] = true); });
  if (!list.length) throw new Error('कम से कम एक ईमेल पता लिखें।');
  if (list.length > MAX_DIRECT) throw new Error('एक बार में ' + MAX_DIRECT + ' पतों तक ही भेजें। ज़्यादा लोगों के लिए Kit में टैग बनाएँ।');
  list.forEach(function (x) {
    if (!/^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(x.email)) throw new Error('यह पता सही नहीं है: ' + x.email);
  });
  return locked_(function () {
    const left = MailApp.getRemainingDailyQuota();
    if (left < list.length) throw new Error('आज Gmail से सिर्फ़ ' + left + ' ईमेल और जा सकते हैं।');
    const cache = CacheService.getScriptCache();
    const out = { sent: [], skipped: [], left: left };
    list.forEach(function (x) {
      const key = 'direct_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, issue.id + '|' + issue.subject + '|' + x.email));
      if (cache.get(key)) { out.skipped.push({ email: x.email, why: 'यह अंक इन्हें अभी भेजा जा चुका है' }); return; }
      try {
        // जिसने न्यूज़लेटर छोड़ दिया हो, उसे यहाँ से भी न जाए
        const sub = (kit_('get', '/subscribers?status=all&email_address=' + encodeURIComponent(x.email)).subscribers || [])[0];
        if (sub && ['cancelled', 'complained'].indexOf(sub.state) >= 0) { out.skipped.push({ email: x.email, why: 'इन्होंने न्यूज़लेटर छोड़ दिया है' }); return; }
        const name = x.name || (sub && sub.first_name) || '';
        cache.put(key, '1', 21600);
        MailApp.sendEmail({ to: x.email, name: SENDER_NAME, subject: issue.subject, body: 'यह न्यूज़लेटर HTML ईमेल में देखें: https://www.themooknayak.com/', htmlBody: issue.html.split('%%NAME%%').join(escape_(name || 'पाठक')).split('%%NAME_EN%%').join(escape_(name || 'Reader')) });
        out.sent.push(x.email);
      } catch (e) {
        cache.remove(key);
        out.skipped.push({ email: x.email, why: e.message });
      }
    });
    out.left = MailApp.getRemainingDailyQuota();
    if (out.sent.length) {
      // पते नहीं रखते, सिर्फ़ गिनती
      const log = directLog_();
      log.unshift({ subject: issue.subject.slice(0, 100), count: out.sent.length, sentAt: new Date().toISOString() });
      props_().setProperty('direct_log', JSON.stringify(log.slice(0, 15)));
    }
    return out;
  });
}

/** Kit के सक्रिय सब्सक्राइबर, एक बार में 1000 तक। tag खाली हो तो पूरी सूची। */
function people_(tag, after) {
  const id = tag ? Number(tag) : 0;
  if (tag && (!Number.isInteger(id) || id < 1)) throw new Error('समूह दोबारा चुनें।');
  const d = kit_('get', (id ? '/tags/' + id : '') + '/subscribers?status=active&slim=true&per_page=1000' + (after ? '&after=' + encodeURIComponent(after) : ''));
  const p = d.pagination || {};
  return {
    people: (d.subscribers || []).map(function (s) { return [s.id, s.email_address, s.first_name || '']; }),
    next: p.has_next_page && p.end_cursor ? p.end_cursor : null
  };
}

/** चुने हुए सब्सक्राइबर को Kit में एक नया टैग देता है। कोई ईमेल नहीं भेजता। */
function makeGroup_(name, ids) {
  name = String(name || '').replace(/[\s,]+/g, ' ').trim().slice(0, 60);
  if (!name) throw new Error('समूह का नाम लिखें।');
  ids = (Array.isArray(ids) ? ids : []).map(Number).filter(function (x, i, a) { return Number.isInteger(x) && x > 0 && a.indexOf(x) === i; });
  if (!ids.length) throw new Error('कम से कम एक व्यक्ति चुनें।');
  if (ids.length > MAX_GROUP) throw new Error('एक समूह में ' + MAX_GROUP + ' लोगों तक ही चुनें।');
  return locked_(function () {
    // पुराने नाम पर जोड़ने से उस समूह के बाकी लोगों को भी ईमेल चला जाता
    const used = (kit_('get', '/tags?per_page=1000').tags || []).some(function (t) { return String(t.name).trim().toLowerCase() === name.toLowerCase(); });
    if (used) throw new Error('"' + name + '" नाम का समूह पहले से है। दूसरा नाम लिखें।');
    const tag = kit_('post', '/tags', { name: name }).tag;
    const key = props_().getProperty('KIT_API_KEY').trim();
    const add = function (list) {
      let failed = [];
      for (let i = 0; i < list.length; i += 20) {
        const part = list.slice(i, i + 20);
        UrlFetchApp.fetchAll(part.map(function (id) {
          return { url: KIT_URL + '/tags/' + tag.id + '/subscribers/' + id, method: 'post', contentType: 'application/json', payload: '{}', headers: { 'X-Kit-Api-Key': key, Accept: 'application/json' }, muteHttpExceptions: true };
        })).forEach(function (r, n) { if (r.getResponseCode() !== 200 && r.getResponseCode() !== 201) failed.push(part[n]); });
      }
      return failed;
    };
    let failed = add(ids);
    if (failed.length) { Utilities.sleep(30000); failed = add(failed); } // Kit एक मिनट में 120 अनुरोध ही लेता है
    if (failed.length === ids.length) throw new Error('Kit ने किसी को समूह में नहीं जोड़ा। एक मिनट बाद दूसरे नाम से कोशिश करें।');
    return { type: 'tag', id: tag.id, name: tag.name, count: ids.length - failed.length, failed: failed.length };
  });
}

function directLog_() { return JSON.parse(props_().getProperty('direct_log') || '[]'); }

function escape_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function audiences_() {
  const tags = kit_('get', '/tags?include=subscriber_count').tags || [];
  let segments = [];
  try { segments = kit_('get', '/segments').segments || []; } catch (e) { /* सेगमेंट न मिलें तो भी टैग दिखें */ }
  const row = function (type) {
    return function (x) { return { type: type, id: x.id, name: x.name, count: typeof x.subscriber_count === 'number' ? x.subscriber_count : null }; };
  };
  return tags.map(row('tag')).concat(segments.map(row('segment')));
}

function broadcast_(issue, sendAt, audience) {
  check_(issue);
  let when = null;
  if (sendAt) {
    when = new Date(sendAt);
    if (isNaN(when.getTime()) || when.getTime() < Date.now() + 60000) throw new Error('भेजने का समय कम से कम एक मिनट आगे का चुनें।');
  }
  let filter = null;
  if (audience) {
    const id = Number(audience.id);
    if (['tag', 'segment'].indexOf(audience.type) < 0 || !Number.isInteger(id) || id < 1) throw new Error('पाठकों का समूह दोबारा चुनें।');
    filter = [{ all: [{ type: audience.type, ids: [id] }], any: null, none: null }];
  }
  return locked_(function () {
    // एक ही अंक, एक ही समूह को गलती से दो बार न जाए
    const cache = CacheService.getScriptCache();
    const key = 'sent_' + issue.id + '_' + (audience ? audience.type + audience.id : 'all');
    if (when && cache.get(key)) throw new Error('यह अंक इन पाठकों को भेजने का अनुरोध पहले ही जा चुका है। "भेजे गए" और Kit में जाँचें।');
    const body = {
      email_template_id: pickTemplate_(), subject: issue.subject, preview_text: issue.preheader || '', content: issue.html,
      description: 'डैशबोर्ड: ' + String(issue.plainSubject || issue.subject).slice(0, 120), public: false,
      published_at: new Date().toISOString(), send_at: when ? when.toISOString() : null
    };
    if (filter) body.subscriber_filter = filter;
    if (when) cache.put(key, '1', 21600);
    try {
      const b = kit_('post', '/broadcasts', body).broadcast;
      return { id: b.id, status: b.status, sendAt: b.send_at || null };
    } catch (e) {
      // Kit ने साफ़ मना किया हो तभी दोबारा भेजने की छूट
      if (when && e.kitStatus >= 400 && e.kitStatus < 500) cache.remove(key);
      throw e;
    }
  });
}

function unschedule_(id) {
  id = Number(id);
  if (!Number.isInteger(id)) throw new Error('न्यूज़लेटर नहीं मिला।');
  const now = kit_('get', '/broadcasts/' + id).broadcast;
  if (now.status !== 'scheduled') throw new Error('यह अब रोका नहीं जा सकता। इसकी स्थिति Kit में देखें।');
  kit_('put', '/broadcasts/' + id, { send_at: null });
  const after = kit_('get', '/broadcasts/' + id).broadcast;
  if (after.status !== 'draft') throw new Error('रुकने की पुष्टि नहीं हुई। तुरंत Kit खोलकर इसे रोकें।');
  return true;
}

function history_() {
  return (kit_('get', '/broadcasts?slim=true&per_page=40').broadcasts || []).map(function (b) {
    return { id: b.id, subject: b.subject || '(बिना विषय)', status: b.status || '', sendAt: b.send_at, createdAt: b.created_at };
  }).concat(directLog_().map(function (d) {
    return { id: 0, subject: d.subject, status: 'direct', count: d.count, sendAt: d.sentAt };
  })).sort(function (a, b) { return new Date(b.sendAt || b.createdAt) - new Date(a.sendAt || a.createdAt); });
}

function stats_(id) {
  if (!Number.isInteger(Number(id))) throw new Error('न्यूज़लेटर नहीं मिला।');
  const s = kit_('get', '/broadcasts/' + Number(id) + '/stats').broadcast.stats;
  return { recipients: s.recipients, opened: s.emails_opened, clicks: s.total_clicks, left: s.unsubscribes };
}

function check_(issue) {
  if (!issue || !issue.id) throw new Error('अंक की जानकारी अधूरी है। पेज दोबारा खोलें।');
  if (!String(issue.subject || '').trim()) throw new Error('विषय लिखें।');
  if (!String(issue.html || '').trim()) throw new Error('अंक खाली है।');
}

/** Kit की API "Starting point" टेम्पलेट नहीं लेती, इसलिए दूसरा चुनते हैं। */
function pickTemplate_() {
  const ok = (kit_('get', '/email_templates').email_templates || []).filter(function (t) { return t.category !== 'Starting point'; });
  const t = ok.filter(function (x) { return x.name === 'Text Only'; })[0] || ok.filter(function (x) { return x.is_default; })[0] || ok[0];
  if (!t) throw new Error('Kit में "Text Only" टेम्पलेट नहीं मिला।');
  return t.id;
}

function kit_(method, path, body) {
  const key = props_().getProperty('KIT_API_KEY');
  if (!key) throw new Error('Kit अभी जुड़ा नहीं है। Script Properties में KIT_API_KEY जोड़ें।');
  const o = { method: method, headers: { 'X-Kit-Api-Key': key.trim(), Accept: 'application/json' }, muteHttpExceptions: true };
  if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  const res = UrlFetchApp.fetch(KIT_URL + path, o), code = res.getResponseCode();
  let data = {};
  try { data = JSON.parse(res.getContentText() || '{}'); } catch (e) { /* JSON नहीं मिला */ }
  if (code >= 200 && code < 300) return data;
  const detail = (data.errors || []).join(', ');
  const err = new Error(code === 401 ? 'Kit ने API Key स्वीकार नहीं की। KIT_API_KEY जाँचें।' : 'Kit से त्रुटि (कोड ' + code + ')' + (detail ? ': ' + detail : ''));
  err.kitStatus = code;
  throw err;
}
