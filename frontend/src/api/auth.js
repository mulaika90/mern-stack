const API_URL =
  import.meta.env.VITE_API_URL || "https://mern-stack-one-psi.vercel.app/api";
async function submitAuthRequest(endpoint, payload) {
  let response;
  const isFormData = payload instanceof FormData;

  try {
    response = await fetch(`${API_URL}/auth/${endpoint}`, {
      method: "POST",
      credentials: "include",
      headers: isFormData ? {} : { "Content-Type": "application/json" },
      body: isFormData ? payload : JSON.stringify(payload)
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        `Can't reach the backend at ${API_URL}. Make sure your backend is running.`
      );
    }
    throw error;
  }

  const contentType = response.headers.get("content-type") || "";
  const result = contentType.includes("application/json")
    ? await response.json()
    : null;

  if (!response.ok) {
    throw new Error(
      result?.message || "We couldn't complete your request. Please try again."
    );
  }

  return result;
}

export function signIn(identity, password) {
  return submitAuthRequest("login", { identity, password });
}

export function signUp(username, email, password, profile = {}) {
  const payload = profile.document ? new FormData() : {};
  const fields = {
    username,
    email,
    password,
    role: profile.role,
    serviceType: profile.serviceType,
    city: profile.city,
    inviteCode: profile.inviteCode
  };

  if (profile.document) {
    Object.entries(fields).forEach(([key, value]) => payload.append(key, value || ""));
    payload.append("document", profile.document);
  } else {
    Object.assign(payload, fields);
  }

  return submitAuthRequest("register", payload);
}

export async function uploadProviderDocument(file) {
  const formData = new FormData();
  formData.append("document", file);
  const response = await fetch(`${API_URL}/auth/provider-documents`, {
    method: "POST",
    credentials: "include",
    body: formData
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result?.message || "Unable to upload provider document.");
  }
  return result;
}

export async function getCurrentUser() {
  const response = await fetch(`${API_URL}/auth/me`, {
    credentials: "include"
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result?.message || "Unable to load your account.");
  }

  return result;
}

export async function updateProfile(username, avatar) {
  const formData = new FormData();
  formData.append("username", username);
  if (avatar) formData.append("avatar", avatar);

  const response = await fetch(`${API_URL}/auth/profile`, {
    method: "PUT",
    credentials: "include",
    body: formData
  });
  const result = await response.json();

  if (!response.ok) {
    throw new Error(result?.message || "Unable to update your profile.");
  }

  return result;
}

export function startGoogleSignIn() {
  window.location.assign(`${API_URL}/auth/google`);
}
