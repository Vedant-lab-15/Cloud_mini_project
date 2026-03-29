FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 5000
CMD ["sh", "-c", "node src/config/migrate.js && node src/config/seed.js && node src/server.js"]
