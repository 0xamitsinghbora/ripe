/**
 * Zero-dependency Expo config plugin that registers Ripe as an Android
 * `ACTION_SEND` (text/plain) share target and converts shared links/captions
 * into a `ripe://app/intake?text=...` VIEW intent before React Native
 * / expo-router reads the launch intent.
 */

const { withAndroidManifest, withMainActivity } = require("expo/config-plugins");

const SHARE_FILTER_ACTION = "android.intent.action.SEND";

function addShareIntentFilter(config) {
  return withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    const mainActivity = app?.activity?.find(
      (a) => a.$?.["android:name"] === ".MainActivity" || a.$?.["android:name"]?.endsWith(".MainActivity"),
    );
    if (!mainActivity) return mod;

    mainActivity["intent-filter"] = mainActivity["intent-filter"] ?? [];
    const alreadyExists = mainActivity["intent-filter"].some((f) =>
      f.action?.some((act) => act.$?.["android:name"] === SHARE_FILTER_ACTION),
    );
    if (!alreadyExists) {
      mainActivity["intent-filter"].push({
        action: [{ $: { "android:name": SHARE_FILTER_ACTION } }],
        category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }],
        data: [{ $: { "android:mimeType": "text/plain" } }],
      });
    }
    return mod;
  });
}

function rewriteMainActivityShareIntent(config) {
  return withMainActivity(config, (mod) => {
    let contents = mod.modResults.contents;
    if (contents.includes("rewriteRipeShareIntent")) {
      // Idempotently fix older prebuilds that used the Expo Router group segment.
      if (contents.includes('.path("/(share)/intake")')) {
        mod.modResults.contents = contents.replace('.path("/(share)/intake")', '.path("/intake")');
      }
      return mod;
    }

    const isKotlin = mod.modResults.language === "kt";
    if (!isKotlin) return mod;

    if (!contents.includes("import android.net.Uri")) {
      contents = contents.replace(
        "import android.os.Bundle",
        "import android.content.Intent\nimport android.net.Uri\nimport android.os.Bundle",
      );
    }

    const helper = `
  private fun rewriteRipeShareIntent(incoming: Intent?): Intent? {
    if (incoming?.action != Intent.ACTION_SEND || incoming.type != "text/plain") return incoming
    val sharedText = incoming.getStringExtra(Intent.EXTRA_TEXT)?.trim().orEmpty()
    if (sharedText.isEmpty()) return incoming
    val targetUri = Uri.Builder()
      .scheme("ripe")
      .authority("app")
      .path("/intake")
      .appendQueryParameter("text", sharedText.take(4000))
      .build()
    return Intent(Intent.ACTION_VIEW, targetUri, this, this::class.java).apply {
      addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
  }
`;

    // Rewrite intent inside onCreate(savedInstanceState) before super.onCreate
    contents = contents.replace(
      /override fun onCreate\(savedInstanceState: Bundle\?\)\s*\{/,
      "override fun onCreate(savedInstanceState: Bundle?) {\n    intent = rewriteRipeShareIntent(intent)",
    );

    // Handle warm-start share intents in onNewIntent without breaking existing overrides
    if (/override fun onNewIntent\(intent:\s*Intent\)\s*\{/.test(contents)) {
      contents = contents.replace(
        /override fun onNewIntent\(intent:\s*Intent\)\s*\{/,
        "override fun onNewIntent(intent: Intent) {\n    val rewritten = rewriteRipeShareIntent(intent) ?: intent\n    setIntent(rewritten)\n    super.onNewIntent(rewritten)\n    return",
      );
    } else {
      contents = contents.replace(
        /(\n\}\s*)$/,
        `\n  override fun onNewIntent(intent: Intent) {\n    val rewritten = rewriteRipeShareIntent(intent) ?: intent\n    setIntent(rewritten)\n    super.onNewIntent(rewritten)\n  }\n${helper}$1`,
      );
      mod.modResults.contents = contents;
      return mod;
    }

    contents = contents.replace(/(\n\}\s*)$/, `\n${helper}$1`);
    mod.modResults.contents = contents;
    return mod;
  });
}

module.exports = function withAndroidShareTarget(config) {
  return rewriteMainActivityShareIntent(addShareIntentFilter(config));
};
