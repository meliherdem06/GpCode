// Only server diagnostics, never transcript or project content.
export function providerMessage(message, lang = document.documentElement.lang) {
  if (!message || !lang.startsWith("tr")) return message;
  if (message === "Claude Agent CLI (`claude`) was not found on PATH.")
    return "Claude Agent CLI (`claude`) PATH üzerinde bulunamadı.";
  const login =
    /^Codex CLI is not signed in\. Sign in from Codex's provider settings, or run `codex login`(?: with CODEX_HOME set to (.+))?\.$/.exec(
      message,
    );
  if (login)
    return (
      "Codex CLI oturumu açık değil. Sağlayıcı ayarlarından Codex’e giriş yapın veya " +
      (login[1]
        ? "CODEX_HOME değerini " + login[1] + " olarak ayarlayıp "
        : "") +
      "`codex login` komutunu çalıştırın."
    );
  return message;
}

export function blankTitle(thread, lang = document.documentElement.lang) {
  return lang.startsWith("tr") &&
    thread.title === "New thread" &&
    !thread.latestUserMessageAt
    ? "Yeni sohbet"
    : thread.title;
}
