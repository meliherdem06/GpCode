// Run against the actual packaged client with an isolated workbench profile.
module.exports = async function checkLanguage(page) {
  async function select(label, option) {
    await page
      .locator('[aria-label="' + label + '"]')
      .first()
      .click();
    const item = page.getByRole("option", { name: option, exact: true });
    await item.waitFor();
    if (option === "Türkçe") {
      const options = await page.getByRole("option").allTextContents();
      const index = options.findIndex(label => label.trim() === "Türkçe");
      if (index < 0 || index > 2)
        throw Error("Türkçe should be visible near the top of General > Language");
    }
    await item.click();
  }
  const settings = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  await settings("Settings").click();
  await select("Language", "Türkçe");
  await page.locator('[aria-label="Dil"]').first().waitFor();
  await page
    .getByText(
      "Sistem varsayılanı, tarayıcınızın veya işletim sisteminizin dilini kullanır.",
      { exact: true },
    )
    .waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.documentElement.lang === "tr");
  const language = page.locator('[aria-label="Dil"]').first();
  // Settings may reopen on refresh depending on the current route.
  if (!(await language.isVisible())) {
    await settings("Ayarlar").or(language).first().waitFor();
    if (!(await language.isVisible())) await settings("Ayarlar").click();
  }
  await select("Dil", "English");
  await page.locator('[aria-label="Language"]').first().waitFor();
  console.log("Turkish persisted after reload and switched back to English");
};
