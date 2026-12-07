const API_URL =
  import.meta.env.VITE_API_URL || "https://mern-stack-one-psi.vercel.app/api";
async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.message || "Notification request failed");
  return result;
}

export const listNotifications = () => request("/notifications");
export const markNotificationRead = (id) =>
  request(`/notifications/${id}/read`, { method: "PATCH" });
export const markAllNotificationsRead = () =>
  request("/notifications/read", { method: "PATCH" });
