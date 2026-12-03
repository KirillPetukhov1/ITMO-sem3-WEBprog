FROM node:24-alpine
RUN apk add --no-cache zip
WORKDIR /app
COPY service/package*.json ./service/
RUN cd service && npm ci --omit=dev
COPY service/*.js ./service/
COPY service/adapter/*.js ./service/adapter/
ENV DATA_DIR=/data
RUN mkdir /data && chown node:node /data
USER node
CMD ["node","service/server.js"]
