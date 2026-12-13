# Build context: repo root (content/ folder bhi chahiye).
#   docker build -f web/Dockerfile -t devops-academy-web .

# ---- Stage 1: React app + content build ----
FROM node:22-alpine AS build
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY content /src/content
COPY web ./
# content:check fail ho to image build bhi fail — adhoora lesson production tak nahi jata.
RUN npm run content:check && npm run build

# ---- Stage 2: sirf static files + nginx ----
FROM nginx:stable-alpine AS runtime
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/web/dist /usr/share/nginx/html
EXPOSE 80
