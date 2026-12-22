import { cpSync, createReadStream, existsSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { defineConfig } from "vite";

const frontendDirectory = fileURLToPath(new URL(".", import.meta.url));
const imageDirectory = resolve(frontendDirectory, "../images");

function siteAssets(): Plugin {
  return {
    name: "site-assets",
    configureServer(server) {
      server.middlewares.use("/images", (request, response, next) => {
        const requestPath = decodeURIComponent(
          new URL(request.url ?? "/", "http://localhost").pathname,
        );
        const filePath = resolve(imageDirectory, `.${requestPath}`);

        if (
          filePath !== imageDirectory &&
          !filePath.startsWith(`${imageDirectory}${sep}`)
        ) {
          response.statusCode = 400;
          response.end("Invalid image path");
          return;
        }

        if (!existsSync(filePath)) {
          next();
          return;
        }

        const contentTypes: Record<string, string> = {
          ".gif": "image/gif",
          ".jpeg": "image/jpeg",
          ".jpg": "image/jpeg",
          ".png": "image/png",
          ".webp": "image/webp",
        };
        response.setHeader(
          "Content-Type",
          contentTypes[extname(filePath).toLowerCase()] ?? "application/octet-stream",
        );
        createReadStream(filePath).pipe(response);
      });
    },
    closeBundle() {
      const outputDirectory = resolve(frontendDirectory, "dist");
      cpSync(imageDirectory, resolve(outputDirectory, "images"), {
        recursive: true,
      });
    },
  };
}

export default defineConfig({
  publicDir: false,
  plugins: [siteAssets()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:3000",
    },
  },
});
