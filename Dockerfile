FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY server.js ./
COPY public ./public
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 443
CMD ["node", "server.js"]
