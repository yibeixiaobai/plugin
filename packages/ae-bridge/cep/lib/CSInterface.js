/*
 * Minimal CSInterface shim for AE Bridge optional CEP extension.
 */
function CSInterface() {}
CSInterface.prototype.evalScript = function (script, callback) {
  if (window.__adobe_cep__ && typeof window.__adobe_cep__.evalScript === "function") {
    window.__adobe_cep__.evalScript(script, callback || function () {});
  } else if (callback) {
    callback(JSON.stringify({ ok: false, error: { code: "CEP_UNAVAILABLE", message: "Adobe CEP runtime not available." } }));
  }
};
