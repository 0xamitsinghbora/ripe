/**
 * Zero-dependency Expo config plugin that registers Ripe as an iOS Share Sheet
 * target (`RipeShareExtension`) and hands shared URLs/captions off to
 * `ripe://app/intake?text=...`, matching `withAndroidShareTarget.js`.
 *
 * Requires macOS / Xcode (or EAS Build) to compile the generated Swift target.
 */

const fs = require("node:fs");
const path = require("node:path");
const { withDangerousMod, withInfoPlist, withXcodeProject } = require("expo/config-plugins");

const EXTENSION_NAME = "RipeShareExtension";
const MAX_SHARED_TEXT = 4000;

function buildShareExtensionPlist(displayName) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>$(DEVELOPMENT_LANGUAGE)</string>
  <key>CFBundleDisplayName</key>
  <string>${displayName}</string>
  <key>CFBundleExecutable</key>
  <string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key>
  <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key>
  <string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
  <key>CFBundleShortVersionString</key>
  <string>$(MARKETING_VERSION)</string>
  <key>CFBundleVersion</key>
  <string>$(CURRENT_PROJECT_VERSION)</string>
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionAttributes</key>
    <dict>
      <key>NSExtensionActivationRule</key>
      <dict>
        <key>NSExtensionActivationSupportsText</key>
        <true/>
        <key>NSExtensionActivationSupportsWebURLWithMaxCount</key>
        <integer>1</integer>
      </dict>
    </dict>
    <key>NSExtensionPointIdentifier</key>
    <string>com.apple.share-services</string>
    <key>NSExtensionPrincipalClass</key>
    <string>$(PRODUCT_MODULE_NAME).ShareViewController</string>
  </dict>
</dict>
</plist>
`;
}

function buildShareViewControllerSwift(scheme) {
  return `import UIKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
  private let urlScheme = "${scheme}"
  private let maxSharedChars = ${MAX_SHARED_TEXT}
  private var didHandle = false

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    guard !didHandle else { return }
    didHandle = true
    extractSharedPayload { [weak self] payload in
      guard let self else { return }
      let trimmed = payload.trimmingCharacters(in: .whitespacesAndNewlines)
      if !trimmed.isEmpty {
        self.openHostApp(sharedText: String(trimmed.prefix(self.maxSharedChars)))
      }
      self.extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
    }
  }

  private func extractSharedPayload(completion: @escaping (String) -> Void) {
    guard let items = extensionContext?.inputItems as? [NSExtensionItem] else {
      completion("")
      return
    }
    var collected: [String] = []
    let group = DispatchGroup()

    for item in items {
      guard let attachments = item.attachments else { continue }
      for provider in attachments {
        if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
          group.enter()
          provider.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil) { data, _ in
            DispatchQueue.main.async {
              if let url = data as? URL {
                collected.append(url.absoluteString)
              }
              group.leave()
            }
          }
        } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
          group.enter()
          provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { data, _ in
            DispatchQueue.main.async {
              if let text = data as? String {
                collected.append(text)
              }
              group.leave()
            }
          }
        }
      }
    }

    group.notify(queue: .main) {
      completion(collected.joined(separator: "\\n"))
    }
  }

  private func openHostApp(sharedText: String) {
    var components = URLComponents()
    components.scheme = urlScheme
    components.host = "app"
    components.path = "/intake"
    components.queryItems = [URLQueryItem(name: "text", value: sharedText)]
    guard let url = components.url else { return }

    // Walk responder chain to invoke UIApplication.open(_:options:completionHandler:) safely on iOS 17/18+.
    var responder: UIResponder? = self
    while let current = responder {
      if let application = current as? UIApplication {
        application.open(url, options: [:], completionHandler: nil)
        return
      }
      responder = current.next
    }
  }
}
`;
}

function ensureSchemeInInfoPlist(config) {
  return withInfoPlist(config, (mod) => {
    const scheme = typeof config.scheme === "string" ? config.scheme : "ripe";
    const urlTypes = Array.isArray(mod.modResults.CFBundleURLTypes)
      ? mod.modResults.CFBundleURLTypes
      : [];
    const hasScheme = urlTypes.some(
      (entry) => Array.isArray(entry.CFBundleURLSchemes) && entry.CFBundleURLSchemes.includes(scheme),
    );
    if (!hasScheme) {
      urlTypes.push({ CFBundleURLSchemes: [scheme] });
      mod.modResults.CFBundleURLTypes = urlTypes;
    }
    return mod;
  });
}

function writeShareExtensionFiles(config) {
  return withDangerousMod(config, [
    "ios",
    (mod) => {
      const scheme = typeof config.scheme === "string" ? config.scheme : "ripe";
      const displayName = config.name || "Ripe";
      const extDir = path.join(mod.modRequest.platformProjectRoot, EXTENSION_NAME);
      fs.mkdirSync(extDir, { recursive: true });
      fs.writeFileSync(path.join(extDir, "Info.plist"), buildShareExtensionPlist(displayName), "utf8");
      fs.writeFileSync(
        path.join(extDir, "ShareViewController.swift"),
        buildShareViewControllerSwift(scheme),
        "utf8",
      );
      return mod;
    },
  ]);
}

function addShareExtensionXcodeTarget(config) {
  return withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    const bundleId = config.ios?.bundleIdentifier || "com.ripe.app";
    const extBundleId = `${bundleId}.ShareExtension`;
    const version = config.version || "1.0.0";

    const existingTarget = project.pbxTargetByName(EXTENSION_NAME);
    if (existingTarget) return mod;

    const target = project.addTarget(
      EXTENSION_NAME,
      "app_extension",
      EXTENSION_NAME,
      extBundleId,
    );
    project.addPbxGroup(
      ["ShareViewController.swift", "Info.plist"],
      EXTENSION_NAME,
      EXTENSION_NAME,
    );
    project.addBuildPhase(
      [`${EXTENSION_NAME}/ShareViewController.swift`],
      "PBXSourcesBuildPhase",
      "Sources",
      target.uuid,
    );

    const configurations = project.pbxXCBuildConfigurationSection();
    for (const key of Object.keys(configurations)) {
      const cfg = configurations[key];
      if (!cfg || typeof cfg !== "object" || !cfg.buildSettings) continue;
      if (cfg.buildSettings.PRODUCT_NAME !== `"${EXTENSION_NAME}"` && cfg.buildSettings.PRODUCT_NAME !== EXTENSION_NAME) {
        continue;
      }
      cfg.buildSettings.PRODUCT_BUNDLE_IDENTIFIER = `"${extBundleId}"`;
      cfg.buildSettings.INFOPLIST_FILE = `"${EXTENSION_NAME}/Info.plist"`;
      cfg.buildSettings.IPHONEOS_DEPLOYMENT_TARGET = "17.0";
      cfg.buildSettings.SWIFT_VERSION = "5.0";
      cfg.buildSettings.CODE_SIGN_STYLE = "Automatic";
      cfg.buildSettings.MARKETING_VERSION = `"${version}"`;
      cfg.buildSettings.CURRENT_PROJECT_VERSION = "1";
      cfg.buildSettings.SKIP_INSTALL = "YES";
      cfg.buildSettings.LD_RUNPATH_SEARCH_PATHS = '"$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"';
      cfg.buildSettings.GENERATE_INFOPLIST_FILE = "NO";
    }

    return mod;
  });
}

module.exports = function withIosShareTarget(config) {
  return addShareExtensionXcodeTarget(writeShareExtensionFiles(ensureSchemeInInfoPlist(config)));
};
module.exports.buildShareExtensionPlist = buildShareExtensionPlist;
module.exports.buildShareViewControllerSwift = buildShareViewControllerSwift;
