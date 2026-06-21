import axios from 'axios';

// In development the Vite proxy forwards /internal and /v1 to localhost:3000,
// so baseURL can stay empty. In production set VITE_API_URL to the API origin.
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '',
  headers: {
    'X-Admin-Key': import.meta.env.VITE_ADMIN_KEY ?? '',
  },
});

// Unwrap Axios errors into a plain Error with the API's message field.
apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    const message: string =
      err.response?.data?.message ?? err.message ?? 'Unknown error';
    return Promise.reject(new Error(message));
  },
);
