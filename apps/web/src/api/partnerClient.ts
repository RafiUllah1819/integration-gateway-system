import axios from 'axios';

export function createPartnerClient(apiKey: string) {
  const client = axios.create({
    baseURL: (import.meta.env.VITE_API_URL as string | undefined) ?? '',
    headers: { 'X-API-Key': apiKey },
  });

  client.interceptors.response.use(
    (res) => res,
    (err) => {
      const message: string =
        err.response?.data?.error?.message ??
        err.response?.data?.message ??
        err.message ??
        'Unknown error';
      return Promise.reject(new Error(message));
    },
  );

  return client;
}
