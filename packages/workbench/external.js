// Only the local workbench's top-level frame can ask the OS to open web links.
function trustedFrame(event, web, origin) {
  const frame = event.senderFrame;
  try {
    return (
      !!origin &&
      event.sender === web &&
      !!frame &&
      frame === web.mainFrame &&
      new URL(frame.url).origin === origin
    );
  } catch {
    return false;
  }
}

async function openWebLink(shell, url) {
  if (
    typeof url !== "string" ||
    !/^https?:\/\//i.test(url) ||
    /[\x00-\x20\x7f\\]/.test(url)
  )
    return false;
  try {
    const parsed = new URL(url);
    if (parsed.username || parsed.password) return false;
    if (
      parsed.protocol !== "https:" &&
      !(
        parsed.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname) &&
        parsed.port
      )
    )
      return false;
    // Do not rebuild signed query strings or log the authorization URL.
    await shell.openExternal(url);
    return true;
  } catch {
    return false;
  }
}

module.exports = { trustedFrame, openWebLink };
