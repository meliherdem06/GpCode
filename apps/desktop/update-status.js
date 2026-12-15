function progressInfo({ transferred, total, percent }) {
  if (
    Number.isFinite(transferred) &&
    transferred >= 0 &&
    Number.isFinite(total) &&
    total > 0 &&
    transferred <= total
  ) {
    return {
      transferred,
      total,
      percent: Math.floor((100 * transferred) / total),
    };
  }
  return Number.isFinite(percent) && percent >= 0 && percent <= 100
    ? { percent: Math.floor(percent) }
    : {};
}

// Replay the last state when the renderer reloads during a download.
function status(win, current) {
  let last;
  const send = () => {
    if (last && !win.isDestroyed()) win.webContents.send("upgrade", last);
  };
  win.webContents.on("did-finish-load", send);
  return (msg, ready, next, failed = false, phase, progress) => {
    last = {
      msg,
      current,
      ready,
      next,
      failed,
      phase: failed ? "error" : ready ? "downloaded" : phase,
      ...progress,
    };
    if (!win.isDestroyed())
      win.setProgressBar?.(
        last.phase === "downloading"
          ? last.percent == null
            ? 2
            : last.percent / 100
          : last.phase === "installing"
            ? 2
            : -1,
      );

    send();
  };
}
function failureMessage(error) {
  const reason = [
    error?.code,
    error?.message,
    error?.localizedFailureReason,
  ].join(" ");
  if (/staging timeout/i.test(reason))
    return "macOS doğrulaması zaman aşımına uğradı. GpCode’u yeniden açıp tekrar deneyin.";
  if (
    /staging unavailable|feed mismatch|unexpected update|invalid update metadata/i.test(
      reason,
    )
  )
    return "Yayımlanan güncelleme paketi bu kurulum için doğrulanamadı. Sürüm bilgilerini kontrol edin.";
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
// Only a subsequent launch can confirm that the installer replaced this copy.
function installReceipt(app, arch) {
  const fs = require("node:fs");
  const path = require("node:path");
  const file = path.join(app.getPath("userData"), "update-" + arch + ".json");
  return {
    write(version) {
      fs.writeFileSync(file, JSON.stringify({ version }), { mode: 0o600 });
    },
    clear() {
      fs.rmSync(file, { force: true });
    },
    read() {
      if (!fs.existsSync(file)) return;
      const { version } = JSON.parse(fs.readFileSync(file, "utf8"));
      this.clear();
      if (!/^\d+\.\d+\.\d+$/.test(version)) return;
      const current = app.getVersion();
      return current.localeCompare(version, "en", { numeric: true }) >= 0
        ? "Güncelleme tamamlandı. Çalışan sürüm " + current + "."
        : "Kurulum tamamlanmadı. Beklenen sürüm " +
            version +
            ", çalışan sürüm " +
            current +
            ". Uygulamalar klasöründeki GpCode’u açın veya güncellemeyi yeniden deneyin.";
    },
  };
}
module.exports = { status, failureMessage, progressInfo, installReceipt };
