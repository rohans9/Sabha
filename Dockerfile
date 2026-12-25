# Sabha — one container, whole app. Node builds the frontend, Python serves it.
# The /srv layout mirrors the repo (backend/, frontend/dist) so the app's
# path configuration resolves identically to local development.
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /srv
COPY backend/requirements.txt ./backend/
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend/app ./backend/app
COPY --from=web /web/dist ./frontend/dist

ENV PORT=8000
EXPOSE 8000
CMD ["sh", "-c", "cd /srv/backend && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
