FROM node:22-alpine AS base
WORKDIR /app

COPY shared/package*.json ./shared/
COPY shared/ ./shared/
RUN npm --prefix shared install && npm --prefix shared run build

COPY frontend/package*.json ./frontend/
RUN npm --prefix frontend install

COPY frontend/ ./frontend/
RUN npm --prefix frontend run build

EXPOSE 3000
CMD ["npm", "--prefix", "frontend", "run", "start"]

