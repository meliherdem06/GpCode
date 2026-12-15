// Replay the last state when the workbench renderer reloads during a download.
function status(win) {
  let last;
  const send = () => {
    if (last && !win.isDestroyed()) win.webContents.send("upgrade", last);
  };
  win.webContents.on("did-finish-load", send);
  return (msg, ready, next, failed = false, percent) => {
    last = { msg, ready, next, failed, percent };
    send();
  };
}
function failureMessage(error) {
  const reason = [
    error?.code,
    error?.message,
    error?.localizedFailureReason,
  ].join(" ");
  if (/signature|code.?sign|imza|did not pass validation/i.test(reason))
    return "Uygulama imzası doğrulanamadı. Resmî paketi indirip yeniden kurun.";
  if (/sha512|checksum|digest|hash mismatch/i.test(reason))
    return "İndirilen paket bütünlük kontrolünden geçemedi. İndirmeyi yeniden deneyin.";
  if (/read.only|translocation|EACCES|EPERM/i.test(reason))
    return "Kurulum konumuna yazılamıyor. Uygulamayı yazılabilir bir konuma taşıyın.";
  if (/ENOSPC|no space/i.test(reason))
    return "Güncelleme için yeterli disk alanı yok.";
  return "Güncelleme alınamadı. Bağlantıyı kontrol edip yeniden deneyin.";
}
module.exports = { status, failureMessage };
