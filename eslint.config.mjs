// @ts-check

import eslint from "@eslint/js";
import { defineConfig } from "eslint/config";
import { configs as tseslintConfigs } from "typescript-eslint";
import expoConfig from "eslint-config-expo/flat.js";
import reactCompiler from "eslint-plugin-react-compiler";

export default defineConfig(
  eslint.configs.recommended,
  expoConfig,
  reactCompiler.configs.recommended,
  tseslintConfigs.strictTypeChecked,
  tseslintConfigs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
      },
    },
    rules: {
      "@typescript-eslint/consistent-type-definitions": ["error", "type"],
      "@typescript-eslint/no-deprecated": "error",
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        {
          allowNumber: true,
        },
      ],
    },
  },
  {
    // UI overhaul guardrails (todo/UI-PLAN.md, Phase 0). Colors come from
    // lib/ui/getColor tokens; raw literals bring back the "template" look.
    // Errors since Phase 7. Justified exceptions use an inline disable
    // comment that states the reason.
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    ignores: ["components/workout/equipment/PlateVisualizer.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/^#[0-9a-fA-F]{3,8}$/]",
          message: "Use a color token from lib/ui/getColor instead of a hex literal.",
        },
        {
          selector: "Literal[value=/^rgba?\\(/]",
          message: "Use getColor(token, opacity) instead of an rgb()/rgba() literal.",
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "@tabler/icons-react-native", message: "Use lucide-react-native — one icon set." },
            { name: "@expo/vector-icons", message: "Use lucide-react-native — one icon set." },
            { name: "expo-linear-gradient", message: "Decorative gradients are out of the design language." },
          ],
        },
      ],
    },
  },
  {
    // Server integration tests read untyped JSON responses on purpose, and
    // node:test's describe/test return promises the runner awaits itself.
    files: ["server/test/**/*.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-return": "off",
      "@typescript-eslint/no-floating-promises": "off",
    },
  },
  {
    // `.testimg` holds downloaded test fixtures and throwaway helper scripts
    // that sit outside the app's tsconfig project.
    // `assets/vendor` is third-party minified code; `.agents` holds tooling config.
    ignores: ["babel.config.js", "metro.config.js", ".testimg/**", "assets/vendor/**", ".agents/**"],
  }
);
