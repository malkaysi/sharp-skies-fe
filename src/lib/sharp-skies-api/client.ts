import axios from "axios";

const baseURL =
  import.meta.env.VITE_SHARP_SKIES_API_BASE_URL ?? "http://localhost:4000";

export const api = axios.create({
  baseURL: `${baseURL}/api`,
});
