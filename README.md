# Stanley Terminal

Stanley Terminal is a web-based market interface with a minimal 3D globe, live market quotes, chart horizons, a scrolling ticker, and OpenAI Realtime voice controls.

![Stanley Terminal interface](docs/stanley-terminal-ui.jpg)

The app is intentionally small:

- `server.js` serves the web app, market data endpoints, and the OpenAI Realtime session endpoint.
- `web/` contains the frontend, Three.js orb, charts, ticker, and voice UI.
- `.env.example` documents the local environment variables.

## Preview

Run the local server:

```sh
npm start
```

Then open:

```text
http://127.0.0.1:5173
```

To use another port:

```sh
PORT=5188 npm start
```

## Voice Setup

Voice chat uses the OpenAI Realtime API. Your API key must stay on the server and should never be committed.

Create a local `.env` file:

```sh
cp .env.example .env
```

Then edit `.env`:

```text
OPENAI_API_KEY=your_openai_api_key_here
PORT=5173
HOST=127.0.0.1
```

The browser never receives the key. It asks the local server for a temporary Realtime connection.

## Market Data

The server fetches quote and chart data from public Yahoo Finance endpoints, with Stooq fallbacks for some chart requests. If a request fails, the app returns fallback sample data so the interface still works.

## Public Repo Safety

This repository is configured to ignore:

- `.env`
- `.stanleyterminal.env`
- local build folders
- old native prototype files
- generated app bundles

Before pushing publicly, make sure `git status --short` does not show any secret or local-only files.

## Scripts

```sh
npm start
```

Starts the local server.

```sh
node --check server.js
node --check web/app.js
```

Runs a lightweight syntax check.
