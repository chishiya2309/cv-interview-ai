import { axiosClient } from './axiosClient.js';

export async function getUserDataSummaryApi() {
  const res = await axiosClient.get('/users/me/data-summary');
  return res.data.data;
}

export async function changePasswordApi({ currentPassword, newPassword }) {
  const res = await axiosClient.patch('/users/me/password', {
    currentPassword,
    newPassword,
  });
  return res.data.data;
}

export async function purgePrivacyDataApi({ password, force = false }) {
  const res = await axiosClient.delete(
    `/users/me/privacy-data?force=${force ? 'true' : 'false'}`,
    { data: { password } }
  );
  return res.data.data;
}

export async function deleteAccountApi({ password, force = false }) {
  await axiosClient.delete(`/users/me?force=${force ? 'true' : 'false'}`, {
    data: { password },
  });
}

/**
 * Clears all local browser CV draft caches (cv_draft_*) — vital when using shared lab/public PCs.
 */
export function clearAllClientCvDrafts() {
  try {
    const keysToRemove = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('cv_draft_')) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    return keysToRemove.length;
  } catch {
    return 0;
  }
}
