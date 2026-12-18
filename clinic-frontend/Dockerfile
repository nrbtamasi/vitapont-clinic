# --- 1. fázis: az Angular alkalmazás production buildje ---
FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx ng build --configuration production

# --- 2. fázis: a statikus fájlok kiszolgálása nginx-szel ---
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/clinic-frontend/browser /usr/share/nginx/html
EXPOSE 80
