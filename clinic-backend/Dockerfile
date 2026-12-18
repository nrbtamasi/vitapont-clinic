# --- 1. fázis: fordítás (TypeScript -> JavaScript) ---
FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# --- 2. fázis: futtatás (csak a production függőségekkel és a lefordított kóddal) ---
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist

EXPOSE 3000

# Indításkor: 1) adatbázis-migrációk, 2) demó adatok (csak üres adatbázisba), 3) az API elindítása
CMD ["sh", "-c", "npx typeorm migration:run -d dist/data-source.js && node dist/seed.js && node dist/main"]
