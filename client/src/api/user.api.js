import { axiosClient } from './axiosClient.js';

export async function changePasswordApi({ currentPassword, newPassword }) {
  const res = await axiosClient.patch('/users/me/password', {
    currentPassword,
    newPassword,
  });
  return res.data.data;
}

export async function deleteAccountApi({ password, force = false }) {
  await axiosClient.delete(`/users/me?force=${force ? 'true' : 'false'}`, {
    data: { password },
  });
}
