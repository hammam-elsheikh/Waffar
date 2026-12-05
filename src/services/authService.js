/**
 * Auth service facade — the ONLY auth import the rest of the app uses.
 *
 * - When `VITE_API_URL` is set (Laravel backend origin, e.g.
 *   http://localhost:8000), every call goes to the real API through
 *   `apiAuthService.js` (Axios + Sanctum cookie session + CSRF).
 * - Otherwise the mock implementation (`mockAuthService.js`) answers, so the
 *   frontend works with zero backend for development and demos.
 *
 * Both implementations share one contract (see `mockAuthService.js`), so
 * pages, hooks and context never change when the backend is connected.
 * Frontend role checks are UX only; the backend enforces authorization
 * and returns 403.
 */
import { API_URL } from './api/client.js';
import apiAuthService from './apiAuthService.js';
import mockAuthService from './mockAuthService.js';

const authService = API_URL ? apiAuthService : mockAuthService;
export const isMockAuth = !API_URL;
export default authService;
