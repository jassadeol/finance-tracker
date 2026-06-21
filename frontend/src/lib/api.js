import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const CAT_COLORS = {
  Savings: "#84A98C",
  Investment: "#3D5A80",
  Expenses: "#E07A5F",
  Spending: "#F4A261",
  Income: "#6B9080",
  Debt: "#E07A5F",
  Uncategorized: "#A8A29E",
};

export const fmt = (n) =>
  (n < 0 ? "-" : "") +
  "$" +
  Math.abs(Number(n || 0)).toLocaleString("en-US", { maximumFractionDigits: 0 });

export const fmtFull = (n) =>
  "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const api = axios.create({ baseURL: API });
export default api;
