const fs = require("node:fs");
const path = require("node:path");
const { version } = require("../../../package.json");

function escapeXml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function manifest(env, release = version) {
  const test = env.GPCODE_STORE_TEST === "1";
  const name = test ? "GpCode.LocalTest" : env.GPCODE_STORE_NAME?.trim();
  const publisher = test ? "CN=GpCode Local Test" : env.GPCODE_STORE_PUBLISHER?.trim();
  const display = test ? "GpCode Local Test" : env.GPCODE_STORE_DISPLAY?.trim();
  if (!name || !/^[a-zA-Z0-9.-]{3,50}$/.test(name) || (!test && name === "GpCode.LocalTest"))
    throw Error("Invalid or missing Package/Identity/Name");
  if (!publisher || !/^CN=.+/i.test(publisher))
    throw Error("Invalid or missing Package/Identity/Publisher");
  if (!display) throw Error("Missing Package/Properties/PublisherDisplayName");
  if (!/^[1-9]\d*\.\d+\.\d+$/.test(release) || release.split(".").some(n => +n > 65535))
    throw Error("Invalid MSIX version");
  const title = test ? "GpCode (Local Test)" : "GpCode";
  return `<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
 xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
 xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
 IgnorableNamespaces="uap rescap">
  <Identity Name="${name}" Publisher="${escapeXml(publisher)}" Version="${release}.0" ProcessorArchitecture="x64"/>
  <Properties>
    <DisplayName>${title}</DisplayName>
    <PublisherDisplayName>${escapeXml(display)}</PublisherDisplayName>
    <Logo>Assets\\StoreLogo.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.26100.0"/>
  </Dependencies>
  <Resources>
    <Resource Language="en-US"/>
    <Resource Language="tr-TR"/>
  </Resources>
  <Applications>
    <Application Id="GpCode" Executable="GpCode.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="${title}" Description="Coding workspace for AI agents, Git and terminal tools"
       BackgroundColor="transparent" Square150x150Logo="Assets\\Square150x150Logo.png"
       Square44x44Logo="Assets\\Square44x44Logo.png"/>
    </Application>
  </Applications>
  <Capabilities>
    <rescap:Capability Name="runFullTrust"/>
  </Capabilities>
</Package>
`;
}

if (require.main === module)
  fs.writeFileSync(path.join(process.argv[2], "AppxManifest.xml"), manifest(process.env));
module.exports = { manifest };
