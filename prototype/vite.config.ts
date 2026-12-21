import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { readFileSync } from "node:fs";

// Keep license notices with the offline prototype even when shared as one file.
const licenses = [
  "react",
  "react-dom",
  "lucide-react",
  "@fontsource-variable/dm-sans",
  "@fontsource-variable/heebo",
]
  .map(
    (pkg) =>
      pkg + "\n" + readFileSync("node_modules/" + pkg + "/LICENSE", "utf8"),
  )
  .join("\n\n");
export default defineConfig(({ mode }) => ({
  publicDir: mode === "hosted" ? "pwa" : false,
  plugins: [
    mode !== "hosted" && viteSingleFile(),
    {
      name: "licenses",
      transformIndexHtml(html) {
        return html.replace(
          "</body>",
          "<!--\n" + licenses.replaceAll("--", "- -") + "\n--></body>",
        );
      },
    },
  ],
  build:
    mode === "hosted"
      ? { outDir: "dist/live", assetsInlineLimit: 0 }
      : { assetsInlineLimit: 4000000 },
}));
