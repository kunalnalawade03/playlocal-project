import express, { type Express } from "express";
import path from "node:path";
import cors from "cors";
import pinoHttp from "pino-http";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import router from "./routes";
import { logger } from "./lib/logger";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
app.use(cors({ credentials: true, origin: true }));
// Docker review builds use a seeded demo player and do not require Clerk keys.
// Real deployments keep Clerk enabled by setting DEMO_MODE=false.
if (process.env.DEMO_MODE !== "true") {
  app.use(
    clerkMiddleware((req) => ({
      publishableKey: publishableKeyFromHost(
        getClerkProxyHost(req) ?? "",
        process.env.CLERK_PUBLISHABLE_KEY,
      ),
    })),
  );
}
// Video uploads are sent as base64 JSON. An 8 MB clip expands by roughly 33%
// during encoding, so leave enough room for the request envelope as well.
app.use(express.json({ limit: "16mb" }));
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

// Serve the compiled React application from the same origin as the API.
// This keeps the submission to one public web port and avoids CORS setup.
if (process.env.NODE_ENV === "production") {
  // Resolve relative to this bundled API file, not pnpm's package working directory.
  const frontendDirectory = path.resolve(
    import.meta.dirname,
    "../../playlocal/dist/public",
  );
  app.use(express.static(frontendDirectory));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path === "/api" || req.path.startsWith("/api/")) {
      next();
      return;
    }
    res.sendFile(path.join(frontendDirectory, "index.html"), (error) => {
      if (error) next(error);
    });
  });
}

export default app;
