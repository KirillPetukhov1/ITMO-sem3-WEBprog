FROM node:24-alpine
RUN apk add --no-cache zip
WORKDIR /app
COPY service/package*.json ./service/
RUN cd service && npm ci --omit=dev
COPY service/*.js ./service/
COPY service/http/ ./service/http/
COPY service/students/ ./service/students/
COPY service/csv/ ./service/csv/
COPY service/audit/ ./service/audit/
COPY service/realtime/ ./service/realtime/
COPY service/rag/ ./service/rag/
ENV DATA_DIR=/data
RUN mkdir /data && chown node:node /data
USER node
CMD ["node","service/server.js"]
