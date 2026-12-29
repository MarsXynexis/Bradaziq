FROM node:22-alpine

ENV TZ=Asia/Jakarta
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY index.js ./
RUN mkdir -p /app/auth_info

EXPOSE 3001
CMD ["node", "index.js"]
