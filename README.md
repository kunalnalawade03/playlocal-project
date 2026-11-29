# PlayLocal

PlayLocal helps people find local sports communities, join games, form groups, and discover practice partners.

## Run locally with Docker

Requirements: Docker Desktop with Docker Compose.

1. Clone this repository.
2. From the repository root, run:

   ```bash
   docker compose up --build
   ```

3. Open [http://localhost:8080](http://localhost:8080).

The review configuration starts in **demo mode**. It does not need a `.env` file, Clerk credentials, or a Gemini API key. A seeded demo player is used so reviewers can explore the main flows. Video analysis returns a clear “not configured” response until a Gemini API key is supplied.

To stop the app:

```bash
docker compose down
```

To remove the local database volume too:

```bash
docker compose down -v
```

## Optional integrations

Copy `.env.example` to `.env` only when configuring optional external services. Never commit real secrets.

- `GEMINI_API_KEY`: enables video feedback.
- `VITE_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`: configure Clerk for a real authenticated deployment. For the hackathon review container, keep `DEMO_MODE=true`.

## Services

- React + Vite frontend, built into static files.
- Express API.
- PostgreSQL database, initialized from the Drizzle schema on startup.

The web application and API are served from the same container and same public port (`8080` on the host, `5000` inside Docker).
