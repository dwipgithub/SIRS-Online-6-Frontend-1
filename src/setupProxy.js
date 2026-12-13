// Khusus "npm start" (server development); tidak dipakai saat build/Docker.
// Permintaan API /apisirs6v2/... diteruskan ke backend lokal, sehingga
// browser hanya melihat satu alamat (mis. http://<IP>:3000), sama seperti
// nginx di Docker: tanpa CORS dan cookie login tetap terkirim.
const { createProxyMiddleware } = require("http-proxy-middleware");

module.exports = function (app) {
  app.use(
    "/apisirs6v2",
    createProxyMiddleware({
      target: process.env.BACKEND_DEV || "http://localhost:5001",
      changeOrigin: false,
    })
  );
};
