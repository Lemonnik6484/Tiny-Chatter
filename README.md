# Tiny Chatter

A small messenger with end-to-end encryption

## Run locally

Requires Node.js 22 or newer.

```sh
npm install
npm start
```

Open `http://localhost:8080/app` \
The root URL is deliberately a fake weather-card \
Local HTTP is only for development because browser Web Crypto requires a secure context (except `localhost`)

## Docker

Docker image can be easily built by running:

```sh
docker build -t tiny-chatter:latest .
```

Server listens on HTTPS/WSS port 443 \
It stores encrypted messages that couldn't be delivered immediately \
As soon as the message is delivered, it is deleted from the server