const API_URL =
  import.meta.env.VITE_API_URL || "https://mern-stack-one-psi.vercel.app/api";
async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {})
    },
    ...options
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.message || "Request failed");
  return result;
}

export const listBookings = () => request("/bookings");
export const listVerifiedProviders = (filters = {}) => {
  const search = new URLSearchParams(filters).toString();
  return request(`/bookings/providers${search ? `?${search}` : ""}`);
};
export const toggleProviderFavorite = (id) =>
  request(`/bookings/providers/${encodeURIComponent(id)}/favorite`, { method: "PUT" });
export const getPublicBookingTracking = (token) =>
  request(`/bookings/public/${encodeURIComponent(token)}`);
export const listProviderAvailability = (providerId) =>
  request(`/bookings/providers/${encodeURIComponent(providerId)}/availability`);
export const listMyAvailability = () =>
  request("/bookings/providers/me/availability");
export const getProviderEarnings = () =>
  request("/bookings/providers/me/earnings");
export const createAvailabilitySlot = (startsAt) =>
  request("/bookings/providers/me/availability", {
    method: "POST",
    body: JSON.stringify({ startsAt })
  });
export const deleteAvailabilitySlot = (id) =>
  request(`/bookings/providers/me/availability/${encodeURIComponent(id)}`, { method: "DELETE" });
export const loadAdminDashboard = (filters = {}) => {
  const search = new URLSearchParams(filters).toString();
  return request(`/bookings/admin/dashboard${search ? `?${search}` : ""}`);
};
export const listServiceCategories = () => request("/bookings/services/categories");
export const listAdminCategories = () => request("/bookings/admin/categories");
export const createServiceCategory = (category) =>
  request("/bookings/admin/categories", { method: "POST", body: JSON.stringify(category) });
export const updateServiceCategory = (id, category) =>
  request(`/bookings/admin/categories/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(category)
  });
export const listAdminUsers = (filters = {}) => {
  const search = new URLSearchParams(filters).toString();
  return request(`/bookings/admin/users${search ? `?${search}` : ""}`);
};
export const setAdminUserBlocked = (id, isBlocked) =>
  request(`/bookings/admin/users/${encodeURIComponent(id)}/block`, {
    method: "PATCH",
    body: JSON.stringify({ isBlocked })
  });
export const listAuditLogs = () => request("/bookings/admin/audit");
export async function downloadAdminReport(filters, format) {
  const search = new URLSearchParams({ ...filters, format }).toString();
  const response = await fetch(`${API_URL}/bookings/admin/export?${search}`, {
    credentials: "include"
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.message || "Could not download report");
  }
  const blob = await response.blob();
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = `sahulat-bookings-${new Date().toISOString().slice(0, 10)}.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
}
export const createBooking = (booking) =>
  request("/bookings", { method: "POST", body: JSON.stringify(booking) });
export const acceptBooking = (id) =>
  request(`/bookings/${id}/accept`, { method: "POST" });
export const rejectBooking = (id, reason) =>
  request(`/bookings/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) });
export const requestBookingReschedule = (id, payload) =>
  request(`/bookings/${id}/reschedule`, { method: "POST", body: JSON.stringify(payload) });
export const respondToRescheduleRequest = (id, decision, message) =>
  request(`/bookings/${id}/reschedule`, {
    method: "PATCH",
    body: JSON.stringify({ decision, message })
  });
export const updateBookingStatus = (id, status) =>
  request(`/bookings/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
export const payForBooking = (id) =>
  request(`/bookings/${id}/pay`, {
    method: "POST",
    headers: { "Idempotency-Key": `sahulat-booking-${id}` }
  });
export const getBookingReceipt = (id) => request(`/bookings/${id}/receipt`);
export const createBookingReview = (id, review) =>
  request(`/bookings/${id}/review`, { method: "POST", body: JSON.stringify(review) });
export const listBookingMessages = (id) =>
  request(`/bookings/${id}/messages`);
export const sendBookingMessage = (id, text) =>
  request(`/bookings/${id}/messages`, {
    method: "POST",
    body: JSON.stringify({ text })
  });
export const listPendingProviders = () =>
  request("/bookings/admin/providers");
export const createAdminProvider = (formData) =>
  request("/bookings/admin/providers", { method: "POST", body: formData });
export const verifyProvider = (id, status) =>
  request(`/bookings/admin/providers/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ status })
  });
