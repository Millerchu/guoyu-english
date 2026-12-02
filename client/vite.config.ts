import fs from "node:fs";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { defineConfig, type Plugin } from "vite";
import uni from "@dcloudio/vite-plugin-uni";

const MEDIA_PREFIX = "/media/";
const MEDIA_ROOT = path.resolve(__dirname, "../media-samples");
const apiProxy = { "/api": process.env.GUOYU_DEV_API_ORIGIN || "http://127.0.0.1:8080" };

function contentTypeFor(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".svg") {
    return "image/svg+xml; charset=utf-8";
  }
  if (ext === ".webp") return "image/webp";
  if (ext === ".mp3") {
    return "audio/mpeg";
  }
  if (ext === ".json") {
    return "application/json; charset=utf-8";
  }
  return "application/octet-stream";
}

function createMediaMiddleware() {
  return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const rawUrl = req.url ?? "";
    const pathname = rawUrl.split("?")[0] ?? "";
    if (!pathname.startsWith(MEDIA_PREFIX)) {
      next();
      return;
    }
    const relative = decodeURIComponent(pathname.slice(MEDIA_PREFIX.length));
    const resolved = path.resolve(MEDIA_ROOT, relative);
    if (!resolved.startsWith(MEDIA_ROOT + path.sep) || !fs.existsSync(resolved)) {
      res.statusCode = 404;
      res.end("Not Found");
      return;
    }
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) {
      res.statusCode = 404;
      res.end("Not Found");
      return;
    }

    const contentType = contentTypeFor(resolved);
    const rangeHeader = req.headers.range;
    res.setHeader("Content-Type", contentType);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "public, max-age=3600");

    if (typeof rangeHeader === "string" && rangeHeader.startsWith("bytes=")) {
      const [startText, endText] = rangeHeader.slice("bytes=".length).split("-");
      const start = startText ? Number.parseInt(startText, 10) : 0;
      const end = endText ? Number.parseInt(endText, 10) : stat.size - 1;
      if (
        Number.isFinite(start) &&
        Number.isFinite(end) &&
        start >= 0 &&
        end >= start &&
        end < stat.size
      ) {
        res.statusCode = 206;
        res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
        res.setHeader("Content-Length", String(end - start + 1));
        fs.createReadStream(resolved, { start, end }).pipe(res);
        return;
      }
    }

    res.statusCode = 200;
    res.setHeader("Content-Length", String(stat.size));
    fs.createReadStream(resolved).pipe(res);
  };
}

function serveMediaSamplesPlugin(): Plugin {
  return {
    name: "guoyu-serve-media-samples",
    configureServer(server) {
      if (fs.existsSync(MEDIA_ROOT)) {
        server.middlewares.use(createMediaMiddleware());
      }
    },
    configurePreviewServer(server) {
      if (fs.existsSync(MEDIA_ROOT)) {
        server.middlewares.use(createMediaMiddleware());
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [uni(), serveMediaSamplesPlugin()],
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
  build: {
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
