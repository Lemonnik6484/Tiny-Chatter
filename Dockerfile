FROM node:22-alpine

ENV NODE_ENV=production \
    DATA_FILE=/data/messages.json \
    PUSH_FILE=/data/push-subscriptions.json \
    VAPID_FILE=/data/vapid-keys.json
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY server.js ./
COPY public ./public
COPY icon.png ./icon.png
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 443
CMD ["node", "server.js"]
