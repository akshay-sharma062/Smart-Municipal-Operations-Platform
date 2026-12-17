FROM node:22-alpine AS base
WORKDIR /app

COPY shared/package*.json ./shared/
COPY shared/ ./shared/
RUN npm --prefix shared install && npm --prefix shared run build

COPY backend/package*.json ./backend/
RUN npm --prefix backend install

COPY backend/ ./backend/
RUN npm --prefix backend run build

EXPOSE 5000
CMD ["node", "backend/dist/server.js"]

