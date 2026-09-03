(() => {
  const loginGate = document.getElementById('loginGate');
  const loginTitle = document.getElementById('loginGateTitle');
  const loginMessage = document.getElementById('loginGateMessage');
  const loginButton = document.getElementById('loginGateButton');
  const postSetupGate = document.getElementById('postSetupGate');
  const scripts = [
    '../img4.nga.178.com/common_res/js_commonLib.js',
    '../img4.nga.178.com/ngabbs/nga_classic/js_color.js',
    './nga-shim.js',
    '../img4.nga.178.com/common_res/js_commonui.js',
    '../img4.nga.178.com/common_res/js_bbscode_core.js',
    '../img4.nga.178.com/ngabbs/nga_classic/js_bbscode_smiles.js',
    '../dist/renderer.js',
    './image-manager.js'
  ];

  const startedAt = performance.now();

  function noteAuthResult(auth) {
    window.__NGA_INITIAL_AUTH_RESULT = auth;
    loginTitle.textContent = '正在初始化应用';
    loginMessage.textContent = auth.startupError
      ? '登录状态检查出现异常，正在继续初始化编辑器…'
      : '登录状态检查完成，正在初始化编辑器…';
    console.info('[startup] auth ready', Math.round(performance.now() - startedAt) + 'ms');
  }

  async function loadApplicationScripts() {
    // Dynamic scripts with async=false execute in insertion order, while the browser can fetch
    // every dependency immediately. Waiting inside the loop made each network round trip serial.
    const pending = scripts.map((src) => new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.onload = resolve;
      script.onerror = () => reject(new Error('无法加载 ' + src));
      document.body.appendChild(script);
    }));
    await Promise.all(pending);
    if (window.__NGA_APP_READY_PROMISE) await window.__NGA_APP_READY_PROMISE;
    const auth = await authPromise;
    if (window.__NGA_FINISH_BOOTSTRAP) window.__NGA_FINISH_BOOTSTRAP(auth);
    console.info('[startup] application ready', Math.round(performance.now() - startedAt) + 'ms');
  }

  const authPromise = window.bbcodePreview.authStatus().catch(error => ({ loggedIn: false, startupError: error.message }));
  window.__NGA_INITIAL_AUTH_PROMISE = authPromise;
  authPromise.then(noteAuthResult);
  // Paint the bootstrap gate once, then load the editor immediately. Authentication and the
  // heavyweight Monaco bundle must run concurrently; serialising them made their delays add up.
  requestAnimationFrame(() => {
    loadApplicationScripts().catch(error => {
      loginGate.hidden = false;
      postSetupGate.hidden = true;
      loginGate.classList.remove('is-checking');
      loginGate.removeAttribute('aria-busy');
      loginTitle.textContent = '应用初始化失败';
      loginMessage.textContent = error.message;
      loginButton.hidden = true;
    });
  });
})();
