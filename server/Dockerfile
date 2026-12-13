# The clinic booking service, on its own.
#
# This file is NOT at the repository root on purpose: a root Dockerfile would
# change how this repository itself is published (a static site becomes a server
# app) and would take the GitHub Pages site down with it. The service is deployed
# beside the site, from this folder.
#
#   docker build -f server/Dockerfile -t ravanplus-clinic . 
#   docker run -p 8080:8080 \
#     -e CLINIC_API_TOKEN=... -e CLINIC_CONTACT_KEY=... \
#     -e CLINIC_ALLOWED_ORIGIN=https://hrshahravi.github.io \
#     ravanplus-clinic
FROM node:22-slim

WORKDIR /app

# Only the two files the service needs, so nothing from the site is shipped.
COPY package.json tsconfig.json ./
RUN npm install --no-audit --no-fund --no-save tsx@4.21.0

COPY server ./server

ENV NODE_ENV=production
EXPOSE 8080

# The service refuses to start without its three secrets, and says which one is
# missing; the container then exits instead of accepting unprotected requests.
CMD ["npx", "tsx", "server/index.ts"]
