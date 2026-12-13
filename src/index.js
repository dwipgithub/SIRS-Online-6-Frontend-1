import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import axios from "axios";
import { URL_BACKEND } from "./utils/konfigurasi";
axios.defaults.withCredentials = true;
axios.defaults.baseURL = URL_BACKEND;

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  // <React.StrictMode basename="">
  <App />,
  // </React.StrictMode>
);
