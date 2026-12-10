/**
 * Axios client for the Laravel API (Sanctum cookie session).
 *
 * - `baseURL` is the Laravel origin from `VITE_API_URL`
 *   (e.g. http://localhost:8000). No API client is created when it is unset —
 *   the app then uses the mock service instead (see `authService.js`).
 * - `withCredentials` sends the Sanctum session cookie; the XSRF token is
 *   read from the `XSRF-TOKEN` cookie by axios automatically.
 * - Before the first state-changing request, `ensureCsrf()` fetches
 *   `/sanctum/csrf-cookie`. A 419 response re-fetches the cookie and retries
 *   once.
 * - A 401 from any request fires `waffer:unauthorized` on `window`, so the
 *   AuthContext can log the user out (session expired / revoked).
 * - Failures are mapped to `AuthError` with the same shape the mock service
 *   uses, so pages never change when the backend is connected.
 */
import axios from "axios";
import { AUTH_ERROR, AuthError } from "../authErrors.js";

export const API_URL = import.meta.env.VITE_API_URL ?? "";

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  withXSRFToken: true,

  headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
});

let csrfPromise = null;
export function ensureCsrf() {
  if (!csrfPromise) {
    csrfPromise = api.get("/sanctum/csrf-cookie").catch((err) => {
      csrfPromise = null;
      throw err;
    });
  }
  return csrfPromise;
}

/** Map Laravel's snake_case 422 field errors to the frontend's camelCase names. */
const FIELD_MAP = Object.freeze({
  full_name: "fullName",
  current_password: "currentPassword",
  password_confirmation: "confirmPassword",
  branch_id: "branchId",
});

function mapFields(errors = {}) {
  const out = {};
  Object.entries(errors).forEach(([key, messages]) => {
    const field = FIELD_MAP[key] ?? key;
    out[field] = Array.isArray(messages) ? messages[0] : messages;
  });
  return out;
}

function toAuthError(err) {
  if (!err.response) {
    return new AuthError(
      AUTH_ERROR.NETWORK,
      "مقدرناش نوصل للسيرفر. اتأكد من النت وحاول تاني.",
    );
  }
  const { status, data } = err.response;
  const message = data?.message;
  switch (status) {
    case 401:
      return new AuthError(
        AUTH_ERROR.UNAUTHORIZED,
        message || "جلستك انتهت. سجّل دخولك تاني.",
      );
    case 403:
      return new AuthError(
        AUTH_ERROR.FORBIDDEN,
        message || "معندكش صلاحية للعملية دي.",
      );
    case 404:
      return new AuthError(
        AUTH_ERROR.TOKEN_INVALID,
        message || "الرابط ده مش صحيح.",
      );
    case 409:
      return new AuthError(
        AUTH_ERROR.EMAIL_TAKEN,
        message || "البريد ده مسجّل قبل كده.",
        mapFields(data?.errors),
      );
    case 410:
      return new AuthError(
        AUTH_ERROR.TOKEN_EXPIRED,
        message || "الرابط ده انتهت صلاحيته. اطلب رابط جديد.",
      );
    case 422:
      return new AuthError(
        AUTH_ERROR.VALIDATION,
        message || "راجع البيانات المدخلة وحاول تاني.",
        mapFields(data?.errors),
      );
    default:
      return new AuthError(
        AUTH_ERROR.UNKNOWN,
        message || "حصلت مشكلة غير متوقعة. حاول تاني.",
      );
  }
}

/**
 * Request wrapper: ensures the CSRF cookie for mutations, retries once on
 * 419 (expired CSRF token), maps errors to AuthError.
 */
export async function apiRequest(config, { needsCsrf = false } = {}) {
  try {
    if (needsCsrf) await ensureCsrf();
    const response = await api.request(config);
    return response.data;
  } catch (err) {
    if (err.response?.status === 419) {
      csrfPromise = null;
      await ensureCsrf();
      const response = await api.request(config);
      return response.data;
    }
    if (err.response?.status === 401) {
      window.dispatchEvent(new CustomEvent("waffer:unauthorized"));
    }
    throw toAuthError(err);
  }
}
