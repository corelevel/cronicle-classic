FROM node:26-bookworm
WORKDIR /opt/cronicle-classic
COPY dist/package*.json ./
RUN CRONICLE_BOOTSTRAP_INSTALL=1 npm ci --omit=dev
COPY --chown=node:node dist/ ./
COPY start.js ./
RUN mkdir -p data queue logs && chown node:node data queue logs
USER node
ENTRYPOINT ["node", "start.js"]
