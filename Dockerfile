FROM node:24.13.0-alpine3.23 AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

ARG BUILD_REVISION=unknown
ARG BUILD_VERSION=0.1.0
ARG VITE_APP_PROFILE=full
ARG VITE_FEATURE_GEOMETRY_PROMPT=
ARG VITE_FEATURE_HANDWRITTEN_FUNCTIONS=false
ARG VITE_FEATURE_MATH_INK_RECOGNITION=false
ARG VITE_FEATURE_SMART_INK=false
ARG VITE_FEATURE_SHARED_HTML_WIDGETS=false
ENV VITE_APP_STAGE=production \
    VITE_APP_PROFILE=${VITE_APP_PROFILE} \
    VITE_BASE_PATH=/board/ \
    VITE_BOARD_API_BASE_URL=/api/v1 \
    VITE_MATH_INK_API_BASE_URL=/api/v1/formula-recognition \
    VITE_FEATURE_DEV_DIAGNOSTICS=false \
    VITE_FEATURE_DOCUMENT_SNAPSHOTS=true \
    VITE_FEATURE_GEOMETRY_PROMPT=${VITE_FEATURE_GEOMETRY_PROMPT} \
    VITE_FEATURE_HANDWRITTEN_FUNCTIONS=${VITE_FEATURE_HANDWRITTEN_FUNCTIONS} \
    VITE_FEATURE_MATH_INK_RECOGNITION=${VITE_FEATURE_MATH_INK_RECOGNITION} \
    VITE_FEATURE_SERVER_SYNC=true \
    VITE_FEATURE_SHARED_HTML_WIDGETS=${VITE_FEATURE_SHARED_HTML_WIDGETS} \
    VITE_FEATURE_SMART_INK=${VITE_FEATURE_SMART_INK} \
    VITE_FEATURE_SMART_INK_DIAGNOSTICS=false
RUN npm run build \
    && printf '%s\n' \
      "{\"version\":\"${BUILD_VERSION}\",\"revision\":\"${BUILD_REVISION}\"}" \
      > dist/build.json

FROM ghcr.io/nginx/nginx-unprivileged:1.30.7-alpine3.24@sha256:0c53a1f2890c3526bfd201440f0fd3970e5b78f80630f58284aad0d34b5ec7bd

USER root
RUN apk upgrade --no-cache \
    && test "$(apk version -t "$(apk info -v nginx | sed -n 's/^nginx-//p' | head -n 1)" 1.30.7-r0)" != '<'

COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
