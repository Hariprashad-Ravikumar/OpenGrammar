// Content scripts cannot be ES modules, so this small classic script loads the real one.
(async () => {
  if (window.__openGrammarLoaded) return;
  window.__openGrammarLoaded = true;
  try {
    await import(chrome.runtime.getURL('src/content/main.js'));
  } catch (err) {
    console.warn('[OpenGrammar] could not start on this page:', err);
  }
})();
