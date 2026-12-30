# Frontend SIRS 6.3 (React CRA, homepage "/v3").
#
# Build image khusus untuk tiap lingkungan. Nilai URL dimasukkan ke bundle
# React melalui --build-arg (mis. oleh .github/workflows/docker.yml).

# Tahap 1 - build React. Dijalankan di arsitektur mesin yang mem-build
# ($BUILDPLATFORM, mis. arm64 di Mac) tanpa emulasi: hasilnya hanya file
# HTML/JS/CSS yang sama untuk semua arsitektur, jadi jauh lebih cepat.
FROM --platform=$BUILDPLATFORM node:22 AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

ARG REACT_APP_URL_BACKEND=/
ARG REACT_APP_URL_SSO
ARG REACT_APP_URL_FRONTEND=
ENV REACT_APP_URL_BACKEND=${REACT_APP_URL_BACKEND} \
    REACT_APP_URL_SSO=${REACT_APP_URL_SSO} \
    REACT_APP_URL_FRONTEND=${REACT_APP_URL_FRONTEND}

RUN npm run build

# Tahap 2 - Nginx: sajikan /v3 (dan /apisirs6v2/ bila dijalankan dengan docker run)
FROM nginx:1.27-alpine

COPY --from=builder /app/build /usr/share/nginx/html/v3
COPY nginx.frontend.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
