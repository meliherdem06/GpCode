// Only server diagnostics, never transcript or project content.
export function providerMessage(message, lang = document.documentElement.lang) {
  if (!message || !lang.startsWith("tr")) return message;
  const login = /^Codex CLI is not signed in\. Sign in from Codex's provider settings, or run `codex login`(?: with CODEX_HOME set to (.+))?\.$/.exec(message);
  if (login) return "Codex CLI oturumu açık değil. Sağlayıcı ayarlarından Codex’e giriş yapın veya " +
    (login[1] ? "CODEX_HOME değerini " + login[1] + " olarak ayarlayıp " : "") +
    "`codex login` komutunu çalıştırın.";
  return message;
}
