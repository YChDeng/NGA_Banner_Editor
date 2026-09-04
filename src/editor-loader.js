let adapterPromise = null;

function loadStylesheet(href) {
  if (document.querySelector(`link[data-editor-styles="${href}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.dataset.editorStyles = href;
  const finalApplicationStyles = document.querySelector('link[href="./app.css"]');
  finalApplicationStyles?.parentNode.insertBefore(link, finalApplicationStyles);
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error('无法加载代码编辑器'));
    document.body.appendChild(script);
  });
}

export function loadEditorAdapter() {
  if (window.__NGA_EDITOR_ADAPTER__) return Promise.resolve(window.__NGA_EDITOR_ADAPTER__);
  if (!adapterPromise) {
    loadStylesheet('../dist/editor-adapter.css');
    adapterPromise = loadScript('../dist/editor-adapter.js').then(() => {
      if (!window.__NGA_EDITOR_ADAPTER__) throw new Error('代码编辑器初始化失败');
      return window.__NGA_EDITOR_ADAPTER__;
    }).catch((error) => {
      adapterPromise = null;
      throw error;
    });
  }
  return adapterPromise;
}
