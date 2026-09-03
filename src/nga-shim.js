(function () {
  const win = window;

  win.__NOW = Math.floor(Date.now() / 1000);
  win.__AJAX_DOMAIN = 'bbs.nga.cn';
  win.__IMG_BASE = 'file://' + location.pathname.replace(/\/src\/index\.html$/i, '/img4.nga.178.com');
  win.__IMGPATH = win.__IMG_BASE + '/ngabbs';
  win.__IMG_STYLE = win.__IMG_BASE + '/ngabbs/nga_classic';
  win.__COMMONRES_PATH = win.__IMG_BASE + '/common_res';
  win.__BBSURL = 'https://bbs.nga.cn';
  win.__CURRENT_FID = 0;
  win.__CURRENT_UID = 0;
  win.__CURRENT_F_BIT = 0;
  win.__GP = win.__GP || {};
  win.__SETTING = Object.assign({ bit: 0, width: 1200, fontSize: 12 }, win.__SETTING || {});
  win.__SCRIPTS = win.__SCRIPTS || {
    rand: Date.now(),
    load: function (_key, cb) { if (typeof cb === 'function') cb(); },
    asyncLoad: function (_src, cb) { if (typeof cb === 'function') cb(); },
    syncLoad: function () {}
  };
  win.loader = win.loader || { script: function (_src, cb) { if (typeof cb === 'function') cb(); } };
  win.__TXT = win.__TXT || function (key) { return key; };

  if (!win.commonui) win.commonui = {};
  const commonui = win.commonui;

  commonui.getAttachBase = function () {
    return win.__NGA_REMOTE_ATTACH_BASE || 'nga-img://img.nga.cn/attachments';
  };

  // Attachments are served over the editor's own scheme, so it has to be accepted here as well or
  // every attachment is misfiled as somebody else's image.
  commonui.ifUrlAttach = commonui.ifUrlAttach || function (value) {
    const url = String(value == null ? '' : value);
    const match = url.match(/^(?:https?|nga-img):\/\/(?:img\d?\.ngacn\.cc|img\d?\.nga\.cn|ngaimg\.178\.com|img\d?\.nga\.178\.com|img\.nga\.donews\.com|img\.nga\.bnbsky\.com|user-file\.nga\.178\.com)\/(attachments\/)?/i);
    return match ? (match[1] ? 2 : 1) : 0;
  };

  // js_bbscode_core turns any src without an http scheme into 'https://' + src, which mangles the
  // editor's nga-img:// addresses into https://nga-img://… and leaves the picture unloadable. This
  // hook is invoked immediately after that step and is the intended place to correct the address.
  commonui.correctAttachUrl = commonui.correctAttachUrl || function (value) {
    return String(value == null ? '' : value).replace(/^https?:\/\/(?=[a-z][a-z0-9+.-]*:\/\/)/i, '');
  };
  commonui.iUrlAttach = commonui.iUrlAttach || commonui.ifUrlAttach;



  commonui.hexToRgba = commonui.hexToRgba || function (hex) {
    const v = hex.replace('#', '');
    const r = parseInt(v.slice(0, 2), 16);
    const g = parseInt(v.slice(2, 4), 16);
    const b = parseInt(v.slice(4, 6), 16);
    const a = v.length >= 8 ? parseInt(v.slice(6, 8), 16) / 255 : 1;
    return [r, g, b, a];
  };


  commonui.checkLinkTable = commonui.checkLinkTable || { _: 2 };
  commonui.checkIframeTable = commonui.checkIframeTable || {};
  commonui.checkSigImg = commonui.checkSigImg || function () { return true; };

  // js_bbscode_core's imgGen asks this before rendering any image that is not an attachment, and
  // silently returns the bare URL instead of an <img> when it says no. NGA implements it as a host
  // whitelist in js_default.js, which the editor does not load, so imgGen used to hit a missing
  // function and abort the whole preview. The list is copied verbatim from
  // img4.nga.178.com/ngabbs/nga_classic/js_default.js so the preview refuses exactly the images
  // NGA itself refuses; keep the two in step when that file is refreshed.
  const NGA_EXTERNAL_IMAGE_HOSTS = /^https?:\/\/(img[0-9]?\.nga\.178\.com|img[0-9]?\.nga\.cn|img[0-9]?\.ngabbs\.com|pic[0-9]?\.178\.com|img\.db\.178\.com|db1?\.178\.com|imgs\.aixifan\.com|pic[0-9]+\.zhimg\.com|[a-z0-9]+\.sinaimg\.cn|image\.sinajs\.cn|pic-bucket\.ws\.126\.net|nimg\.ws\.126\.net|steampipe\.steamcontent\.tnkjmec\.com|st\.dl\.eccdnx\.com|st\.dl\.bscstorage\.net|st\.dl\.pinyuncloud\.com|dl\.steam\.ksyna\.com|cdn\.mileweb\.cs\.steampowered\.com\.8686c\.com|cdn-ws\.content\.steamchina\.com|cdn-qc\.content\.steamchina\.com|cdn-ali\.content\.steamchina\.com|[a-z0-9]+\.csgo\.wmsj\.cn|[a-z0-9]+\.dota2\.wmsj\.cn|cdn\.cloudflare\.steamstatic\.com|pic\.imgdb\.cn|liquipedia\.net|clan\.akamai\.steamstatic\.com\/images|dota2\.fandom\.com|redive\.estertion\.win|bestdori\.com|imgbb\.com|i\.ibb\.co|shp\.qpic\.cn|docimg[0-9]+\.docs\.qq\.com|ricochet\.cn|dragalialost\.akamaized\.net|sh0wer1ee\.gitee\.io|shadowverse\.com|shadowverse\.jp|sv\.163\.com|sv\.res\.netease\.com|shadowverse-portal\.com|imgchr\.com|img\.vim-cn\.com|[a-z0-9]+\.hypergryph\.com|web\.hycdn\.cn|prts\.wiki|news\.fate-go\.jp|game\.bilibili\.com|i0\.hdslb\.com|fgo\.wiki|m\.qpic\.cn|upload-bbs\.mihoyo\.com|pic\.imgdb\.cn|images\.contentstack\.io|ossweb-img\.qq\.com\/upload\/webplat\/info\/lol|img\.expreview\.com|techpowerup\.com|hearthstone\.nosdn\.127\.net|nie\.res\.netease\.com|smhtv-pic\.tga\.qq\.com|img\.crawler\.qq\.com\/cfwebcap|static\.gametalk\.qq\.com\/image|upload-bbs\.miyoushe\.com|sbwsz\.com|xyoss\.g\.com\.cn|shadowverse-wb\.com|webview11\.shadowverse-wb\.jp|hs\.res\.netease\.com)\//;

  commonui.checkOtherImg = commonui.checkOtherImg || function (url) {
    const value = String(url == null ? '' : url);
    // Attachments reach this branch too once their address has been rewritten to the editor's own
    // scheme, and those must never be suppressed.
    if (value.startsWith('nga-img://') || commonui.ifUrlAttach(value)) return 1;
    return NGA_EXTERNAL_IMAGE_HOSTS.test(value) ? 1 : 0;
  };
  commonui.domainSelect = commonui.domainSelect || function () { return 'https://bbs.nga.cn'; };
  commonui.QRCode = commonui.QRCode || { loadDataUrl: function () {} };

  if (!win.__NUKE) {
    win.__NUKE = {
      inheritClone: function (o) {
        if (o == null || typeof o !== 'object') return o;
        function F() {}
        F.prototype = o;
        return new F();
      },
      simpleClone: function (o) {
        if (o == null || typeof o !== 'object') return o;
        return Object.assign(Array.isArray(o) ? [] : {}, o);
      }
    };
  }

  win.__NUKE.inheritClone = win.__NUKE.inheritClone || function (o) {
    if (o == null || typeof o !== 'object') return o;
    function F() {}
    F.prototype = o;
    return new F();
  };


  win.__NUKE.doRequest2 = win.__NUKE.doRequest2 || function () {};
  win.__NUKE.addCss = win.__NUKE.addCss || function (css) {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  };

  if (!win.ubbcode) win.ubbcode = {};
  win.__NGA_PATCH_UBBCODE_ATTACH = function () {
    if (!win.ubbcode || !win.ubbcode.attach) return;
    const originalCheck = win.ubbcode.attach.check && win.ubbcode.attach.check.bind(win.ubbcode.attach);
    win.ubbcode.attach.cache = win.ubbcode.attach.cache || {};
    win.ubbcode.attach.check = function (id, src) {
      if (originalCheck) return originalCheck(id, src);
      return this.parseName ? this.parseName(src) : { url: src, size: 0, w: 0, h: 0, thumb: 0 };
    };
    win.ubbcode.attach.disp = win.ubbcode.attach.disp || function () {};
  };

  document.addEventListener('click', function (event) {
    const target = event.target instanceof Element ? event.target.closest('a') : null;
    if (!target || !target.closest('#preview')) return;
    const href = target.getAttribute('href') || '';
    if (!href || /^javascript:/i.test(href)) return;
    event.preventDefault();
    event.stopPropagation();
    if (win.bbcodePreview && typeof win.bbcodePreview.openExternal === 'function') {
      win.bbcodePreview.openExternal(href).catch(function (error) {
        console.error('[external-link]', error);
      });
    }
  });
})();
