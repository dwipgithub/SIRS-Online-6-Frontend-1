# Frontend SIRS 6.3 (React CRA, homepage "/v3").
#
# Build SEKALI untuk semua lingkungan: alamat backend/SSO/frontend TIDAK
# ditanam di image (semua file .env dikecualikan lewat .dockerignore).
# Alamat dibaca browser dari /v3/config.js yang dipasang saat deploy:
#   - Kubernetes : k8s/<lingkungan>/config.js  (kubectl apply -k k8s/<lingkungan>)
#   - docker run : -v $PWD/k8s/lokal/config.js:/usr/share/nginx/html/v3/config.js:ro
# Tanpa config.js yang dipasang, halaman login menampilkan
# "Alamat SSO belum diatur".

# Tahap 1 - build React. Dijalankan di arsitektur mesin yang mem-build
# ($BUILDPLATFORM, mis. arm64 di Mac) tanpa emulasi: hasilnya hanya file
# HTML/JS/CSS yang sama untuk semua arsitektur, jadi jauh lebih cepat.
FROM --platform=$BUILDPLATFORM node:22 AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Tahap 2 - Nginx: sajikan /v3 (dan /apisirs6v2/ bila dijalankan dengan docker run)
FROM nginx:1.27-alpine

COPY --from=builder /app/build /usr/share/nginx/html/v3
COPY nginx.frontend.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
