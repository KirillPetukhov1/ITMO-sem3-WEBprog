FROM node:24-alpine
RUN apk add --no-cache zip
WORKDIR /app
COPY service/package*.json ./service/
RUN cd service && npm ci --omit=dev
ARG REALTIME_TRANSPORT
COPY variants/${REALTIME_TRANSPORT}/package*.json ./adapter/
RUN cd adapter && npm ci --omit=dev
COPY service/*.js ./service/
COPY variants/${REALTIME_TRANSPORT}/*.js ./adapter/
ENV VARIANT_DIR=../adapter DATA_DIR=/data
RUN mkdir /data && chown node:node /data
USER node
CMD ["node","service/server.js"]
