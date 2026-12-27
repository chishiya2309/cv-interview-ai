import { axiosClient } from './axiosClient.js';

export async function registerApi(payload) {
  const res = await axiosClient.post('/auth/register', payload);
  return res.data.data;
}

export async function loginApi(payload) {
  const res = await axiosClient.post('/auth/login', payload);
  return res.data.data;
}

let inflightRefreshPromise = null;

export async function refreshSessionApi() {
  if (!inflightRefreshPromise) {
    inflightRefreshPromise = axiosClient
      .post('/auth/refresh')
      .then((res) => res.data.data)
      .finally(() => {
        inflightRefreshPromise = null;
      });
  }
  return inflightRefreshPromise;
}

export async function logoutApi() {
  await axiosClient.post('/auth/logout');
}

export async function fetchMeApi() {
  const res = await axiosClient.get('/users/me');
  return res.data.data;
}
