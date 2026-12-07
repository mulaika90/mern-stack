import { lazy, Suspense, useEffect, useRef, useState } from "react";
import AuthForm from "./components/AuthForm.jsx";
import BrandMark from "./components/BrandMark.jsx";
import QRCode from "qrcode";
import { Helmet } from "react-helmet-async";
import { translate } from "./i18n.js";
import { API_URL } from "./api/config.js";
import {
  acceptBooking,
  createAvailabilitySlot,
  createAdminProvider,
  createServiceCategory,
  createBookingReview,
  createBooking,
  deleteAvailabilitySlot,
  downloadAdminReport,
  getProviderEarnings,
  getPublicBookingTracking,
  getBookingReceipt,
  listMyAvailability,
  listProviderAvailability,
  listVerifiedProviders,
  listBookings,
  listBookingMessages,
  listAdminCategories,
  listAdminUsers,
  listAuditLogs,
  listServiceCategories,
  loadAdminDashboard,
  payForBooking,
  rejectBooking,
  requestBookingReschedule,
  respondToRescheduleRequest,
  setAdminUserBlocked,
  sendBookingMessage,
  toggleProviderFavorite,
  updateBookingStatus,
  updateServiceCategory,
  listPendingProviders,
  verifyProvider
} from "./api/bookings.js";

import {
  getCurrentUser,
  signIn,
  signUp,
  startGoogleSignIn,
  updateProfile
} from "./api/auth.js";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from "./api/notifications.js";

const AdminAnalyticsCharts = lazy(() => import("./components/AdminAnalyticsCharts.jsx"));

const SERVICE_CATEGORIES = [
  { name: "Home service", icon: "⌂", description: "Repairs, maintenance and help around the home." },
  { name: "Health appointment", icon: "✚", description: "Find care and book a health appointment." },
  { name: "Tuition", icon: "✎", description: "Connect with tutors for everyday learning." },
  { name: "Cleaning", icon: "✳", description: "Make more room in your day with cleaning help." },
  { name: "Electrical work", icon: "ϟ", description: "Get help with electrical repairs and fittings." }
];
const SERVICE_PRICES = {
  "Home service": 2500,
  "Health appointment": 3000,
  Tuition: 2000,
  Cleaning: 1800,
  "Electrical work": 2200
};

const THEME_PREFERENCE_KEY = "sahulat-theme";
const THEME_PALETTE_VERSION_KEY = "sahulat-theme-palette";
const THEME_PALETTE_VERSION = "purple-dark-v1";
const LANGUAGE_PREFERENCE_KEY = "sahulat-language";

function playNewJobAlert() {
  try {
    const audio = new window.AudioContext();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, audio.currentTime);
    gain.gain.setValueAtTime(0.001, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, audio.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.28);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.3);
    oscillator.onended = () => audio.close();
  } catch (error) {
    console.error("Could not play new job alert sound:", error);
  }
}

function toLocalDateTimeInput(value) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function getBookingPrice(booking) {
  return Number(booking.paymentAmount ?? SERVICE_PRICES[booking.serviceType] ?? 2500);
}

export default function App() {
  const [mode, setMode] = useState("signup");
  const [theme, setTheme] = useState(() => {
    if (localStorage.getItem(THEME_PALETTE_VERSION_KEY) !== THEME_PALETTE_VERSION) {
      localStorage.setItem(THEME_PALETTE_VERSION_KEY, THEME_PALETTE_VERSION);
      return "dark";
    }
    return localStorage.getItem(THEME_PREFERENCE_KEY) || "dark";
  });
  const [language, setLanguage] = useState(() =>
    localStorage.getItem(LANGUAGE_PREFERENCE_KEY) === "ur" ? "ur" : "en"
  );
  const [activePage, setActivePage] = useState("overview");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [user, setUser] = useState(null);
  const [profileForm, setProfileForm] = useState({ username: "" });
  const [profileImage, setProfileImage] = useState(null);
  const [profileImagePreview, setProfileImagePreview] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [adminProviderForm, setAdminProviderForm] = useState({
    username: "",
    email: "",
    serviceType: "",
    city: "",
    password: ""
  });
  const [adminProviderDocument, setAdminProviderDocument] = useState(null);
  const [adminProviderFormVersion, setAdminProviderFormVersion] = useState(0);
  const [creatingAdminProvider, setCreatingAdminProvider] = useState(false);
  const [bookings, setBookings] = useState([]);
  const [verifiedProviders, setVerifiedProviders] = useState([]);
  const [pendingProviders, setPendingProviders] = useState([]);
  const [newJobCount, setNewJobCount] = useState(0);
  const [liveAdminStats, setLiveAdminStats] = useState(null);
  const [chatBookingId, setChatBookingId] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [chatSending, setChatSending] = useState(false);
  const [rejectingBookingId, setRejectingBookingId] = useState("");
  const [rejectSaving, setRejectSaving] = useState(false);
  const [reschedulingBookingId, setReschedulingBookingId] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("");
  const [rescheduleLoading, setRescheduleLoading] = useState(false);
  const chatBookingIdRef = useRef("");
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [adminDashboard, setAdminDashboard] = useState(null);
  const [serviceCategories, setServiceCategories] = useState(SERVICE_CATEGORIES);
  const [adminCategories, setAdminCategories] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [adminUserFilters, setAdminUserFilters] = useState({ search: "", role: "", status: "" });
  const [categoryForm, setCategoryForm] = useState({ name: "", icon: "✳", description: "" });
  const [categorySaving, setCategorySaving] = useState(false);
  const [adminUserSavingId, setAdminUserSavingId] = useState("");
  const [adminFilters, setAdminFilters] = useState({
    search: "",
    status: "",
    category: "",
    area: ""
  });
  const [providerFilters, setProviderFilters] = useState({
    search: "",
    service: "",
    minRating: "0",
    maxPrice: "",
    favoritesOnly: false
  });
  const adminFiltersRef = useRef(adminFilters);
  const [receipt, setReceipt] = useState(null);
  const [receiptQrCode, setReceiptQrCode] = useState("");
  const [trackingToken] = useState(() => new URLSearchParams(window.location.search).get("track") || "");
  const [publicTracking, setPublicTracking] = useState(null);
  const [trackingError, setTrackingError] = useState("");
  const [providerSlots, setProviderSlots] = useState([]);
  const [myAvailability, setMyAvailability] = useState([]);
  const [availabilityStart, setAvailabilityStart] = useState("");
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [providerEarnings, setProviderEarnings] = useState(null);
  const [reportLoading, setReportLoading] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [bookingNotice, setBookingNotice] = useState("");
  const [bookingActionIds, setBookingActionIds] = useState([]);
  const [bookingForm, setBookingForm] = useState({
    serviceType: "",
    address: "",
    area: "",
    scheduledAt: "",
    providerId: "",
    availabilitySlotId: "",
    notes: ""
  });
  adminFiltersRef.current = adminFilters;

  useEffect(() => {
    localStorage.setItem(THEME_PREFERENCE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(LANGUAGE_PREFERENCE_KEY, language);
    document.documentElement.lang = language === "ur" ? "ur" : "en";
    document.documentElement.dir = language === "ur" ? "rtl" : "ltr";
  }, [language]);

  useEffect(() => {
    listServiceCategories()
      .then((result) => setServiceCategories(result.categories))
      .catch((requestError) => setBookingError(requestError.message));
  }, []);

  useEffect(() => {
    if (!user) return;
    setProfileForm({
      username: user.username || ""
    });
    setProfileImage(null);
  }, [user?.id]);

  useEffect(() => {
    if (!profileImage) {
      setProfileImagePreview(user?.avatarUrl || "");
      return undefined;
    }
    const previewUrl = URL.createObjectURL(profileImage);
    setProfileImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [profileImage, user?.avatarUrl]);

  useEffect(() => {
    const currentUrl = new URL(window.location.href);
    const authStatus = currentUrl.searchParams.get("auth");
    const oauthError = currentUrl.searchParams.get("oauthError");

    if (authStatus !== "google-success" && !oauthError) {
      return;
    }

    window.history.replaceState(
      {},
      "",
      `${currentUrl.pathname}${currentUrl.hash}`
    );

    if (oauthError) {
      setError(
        oauthError === "google-not-configured"
          ? "Google sign-in is not configured. Check your backend credentials."
          : oauthError === "account-blocked"
            ? "This account has been blocked. Contact Sahulat support."
            : "Google sign-in failed. Please try again."
      );
      return;
    }

    getCurrentUser()
      .then((result) => setUser(result.user))
      .catch((requestError) => setError(requestError.message));
  }, []);

  useEffect(() => {
    if (!user) return;
    const refreshBookings = () =>
      listBookings()
        .then((result) => setBookings(result.bookings))
        .catch((requestError) => setBookingError(requestError.message));

    const refreshAdminDashboard = () => {
      if (user.role !== "admin") return;
      loadAdminDashboard(adminFiltersRef.current)
        .then(setAdminDashboard)
        .catch((requestError) => setBookingError(requestError.message));
    };

    refreshBookings();
    if (user.role === "admin") {
      listPendingProviders()
        .then((result) => setPendingProviders(result.providers))
        .catch((requestError) => setBookingError(requestError.message));
      loadAdminDashboard()
        .then(setAdminDashboard)
        .catch((requestError) => setBookingError(requestError.message));
      listAdminCategories()
        .then((result) => setAdminCategories(result.categories))
        .catch((requestError) => setBookingError(requestError.message));
      listAdminUsers()
        .then((result) => setAdminUsers(result.users))
        .catch((requestError) => setBookingError(requestError.message));
      listAuditLogs()
        .then((result) => setAuditLogs(result.logs))
        .catch((requestError) => setBookingError(requestError.message));
    }
    if (user.role === "customer") {
      listVerifiedProviders()
        .then((result) => setVerifiedProviders(result.providers))
        .catch((requestError) => setBookingError(requestError.message));
    }

    const refreshNotifications = () =>
      listNotifications()
        .then((result) => {
          setNotifications(result.notifications);
          setUnreadCount(result.unreadCount);
        })
        .catch((requestError) => setBookingError(requestError.message));

    refreshNotifications();

    const eventSource = new EventSource(`${API_URL}/events`, { withCredentials: true });
    let hasOpened = false;
    eventSource.onopen = () => {
      if (hasOpened) {
        refreshBookings();
        refreshNotifications();
        refreshAdminDashboard();
        if (user.role === "customer") {
          listVerifiedProviders()
            .then((result) => setVerifiedProviders(result.providers))
            .catch((requestError) => setBookingError(requestError.message));
        }
        if (user.role === "admin") {
          listPendingProviders()
            .then((result) => setPendingProviders(result.providers))
            .catch((requestError) => setBookingError(requestError.message));
          listAdminUsers()
            .then((result) => setAdminUsers(result.users))
            .catch((requestError) => setBookingError(requestError.message));
        }
      }
      hasOpened = true;
    };

    const listen = (eventName, handler) => {
      eventSource.addEventListener(eventName, (event) => {
        try {
          handler(JSON.parse(event.data));
        } catch (requestError) {
          console.error(`Could not read live ${eventName} event:`, requestError);
        }
      });
    };

    listen("job:new", (payload = {}) => {
      refreshBookings();
      if (user.role === "provider") {
        setNewJobCount((current) => current + (payload.pendingCount || 1));
        playNewJobAlert();
      }
    });
    listen("booking:updated", (booking) => {
      refreshBookings();
      refreshAdminDashboard();
      if (user.role === "customer" && booking?.status === "Accepted") {
        const price = getBookingPrice(booking);
        setActivePage("bookings");
        setBookingNotice(`${booking.serviceType} request accepted. Work price: PKR ${price.toLocaleString()}.`);
      }
    });
    listen("reschedule:requested", refreshBookings);
    listen("booking:created", refreshAdminDashboard);
    listen("payment:updated", refreshAdminDashboard);
    listen("chat:message", ({ bookingId, message }) => {
      if (chatBookingIdRef.current !== bookingId) return;
      setChatMessages((current) =>
        current.some((item) => item._id === message._id)
          ? current
          : [...current, message]
      );
    });
    listen("dashboard:stats", (stats) => {
      if (user.role === "admin") setLiveAdminStats(stats);
    });
    listen("user:status", ({ userId, isBlocked }) => {
      setAdminUsers((current) =>
        current.map((adminUser) =>
          adminUser._id === userId ? { ...adminUser, isBlocked } : adminUser
        )
      );
    });
    listen("provider:verified", () => {
      getCurrentUser()
        .then((result) => setUser(result.user))
        .catch((requestError) => setBookingError(requestError.message));
    });
    listen("provider:application", () => {
      if (user.role === "admin") {
        listPendingProviders()
          .then((result) => setPendingProviders(result.providers))
          .catch((requestError) => setBookingError(requestError.message));
      }
    });
    listen("notification:new", (notification) => {
      setNotifications((current) => [notification, ...current].slice(0, 50));
      setUnreadCount((current) => current + 1);
    });
    listen("auth:revoked", ({ message }) => {
      eventSource.close();
      setUser(null);
      setMode("login");
      setError(message || "Your account access has been revoked.");
    });

    return () => eventSource.close();
  }, [user?.id, user?.role, user?.providerProfile?.verificationStatus]);

  useEffect(() => {
    if (!trackingToken) return undefined;
    let active = true;
    const refreshTracking = () => {
      getPublicBookingTracking(trackingToken)
        .then((result) => {
          if (!active) return;
          setPublicTracking(result.tracking);
          setTrackingError("");
        })
        .catch((requestError) => {
          if (!active) return;
          setTrackingError(requestError.message);
        });
    };
    refreshTracking();
    const intervalId = window.setInterval(refreshTracking, 30000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [trackingToken]);

  useEffect(() => {
    if (!receipt?.publicTrackingToken) {
      setReceiptQrCode("");
      return undefined;
    }

    let active = true;
    const trackingUrl = new URL(window.location.href);
    trackingUrl.search = "";
    trackingUrl.hash = "";
    trackingUrl.searchParams.set("track", receipt.publicTrackingToken);
    QRCode.toDataURL(trackingUrl.toString(), { width: 180, margin: 1 })
      .then((dataUrl) => {
        if (active) setReceiptQrCode(dataUrl);
      })
      .catch((requestError) => {
        if (active) setBookingError(`Could not create the tracking QR code: ${requestError.message}`);
      });
    return () => {
      active = false;
    };
  }, [receipt?.publicTrackingToken]);

  useEffect(() => {
    if (user?.role !== "customer" || !bookingForm.providerId) {
      setProviderSlots([]);
      return undefined;
    }
    let active = true;
    setProviderSlots([]);
    listProviderAvailability(bookingForm.providerId)
      .then((result) => {
        if (active) setProviderSlots(result.slots);
      })
      .catch((requestError) => {
        if (active) setBookingError(requestError.message);
      });
    return () => {
      active = false;
    };
  }, [user?.role, bookingForm.providerId]);

  useEffect(() => {
    if (user?.role !== "provider" || activePage !== "availability") return undefined;
    let active = true;
    setAvailabilityLoading(true);
    listMyAvailability()
      .then((result) => {
        if (active) setMyAvailability(result.slots);
      })
      .catch((requestError) => {
        if (active) setBookingError(requestError.message);
      })
      .finally(() => {
        if (active) setAvailabilityLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.role, user?.id, activePage]);

  useEffect(() => {
    if (user?.role !== "provider" || activePage !== "earnings") return undefined;
    let active = true;
    getProviderEarnings()
      .then((result) => {
        if (active) setProviderEarnings(result);
      })
      .catch((requestError) => {
        if (active) setBookingError(requestError.message);
      });
    return () => {
      active = false;
    };
  }, [user?.role, user?.id, activePage]);

  async function handleSubmit(values) {
    if (values.error) {
      setError(values.error);
      return;
    }

    setError("");
    setLoading(true);

    try {
      const result =
        mode === "signup"
          ? await signUp(
              values.username,
              values.email,
              values.password,
              {
                role: values.role,
                serviceType: values.serviceType,
                city: values.city,
                inviteCode: values.inviteCode,
                document: values.document
              }
            )
          : await signIn(
              values.identity,
              values.password
            );

      setUser(result.user);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function changeMode(nextMode) {
    setError("");
    setMode(nextMode);
  }

  function handleGoogleSignIn() {
    setError("");
    startGoogleSignIn();
  }

  function handleSignOut() {
    setUser(null);
    setActivePage("overview");
  }

  async function handleCreateBooking(event) {
    event.preventDefault();
    setBookingError("");
    setBookingNotice("");
    try {
      const bookingResponse = await createBooking({
        ...bookingForm,
        scheduledAt: new Date(bookingForm.scheduledAt).toISOString()
      });
      setBookingForm({
        serviceType: "",
        address: "",
        area: "",
        scheduledAt: "",
        providerId: "",
        availabilitySlotId: "",
        notes: ""
      });
      setBookingNotice(bookingResponse.notificationWarning || "");
      const bookingList = await listBookings();
      setBookings(bookingList.bookings);
      setActivePage("bookings");
    } catch (requestError) {
      setBookingError(requestError.message);
    }
  }

  async function handleBookingAction(id, action) {
    setBookingError("");
    setBookingNotice("");
    if (bookingActionIds.includes(id)) return;
    setBookingActionIds((current) => [...current, id]);

    try {
      const actionResult = action === "Accept"
        ? await acceptBooking(id)
        : await updateBookingStatus(id, action);
      const result = await listBookings();
      setBookings(result.bookings);
      if (action === "Accept") setNewJobCount((current) => Math.max(0, current - 1));
      if (actionResult.availabilityWarning) setBookingNotice(actionResult.availabilityWarning);
    } catch (requestError) {
      if (action === "Accept" && requestError.message === "Booking is no longer available") {
        try {
          const result = await listBookings();
          setBookings(result.bookings);
          setBookingNotice("That booking was just accepted by another provider. Your list has been refreshed.");
        } catch (refreshError) {
          setBookingError(refreshError.message);
        }
      } else {
        setBookingError(requestError.message);
      }
    } finally {
      setBookingActionIds((current) => current.filter((bookingId) => bookingId !== id));
    }
  }

  async function handlePayBooking(id) {
    setBookingError("");
    if (bookingActionIds.includes(id)) return;
    setBookingActionIds((current) => [...current, id]);
    try {
      const result = await payForBooking(id);
      setUser((current) => ({ ...current, walletBalance: result.walletBalance }));
      const [bookingResult, receiptResult] = await Promise.all([
        listBookings(),
        getBookingReceipt(id)
      ]);
      setBookings(bookingResult.bookings);
      setReceipt(receiptResult.receipt);
      setActivePage("receipt");
    } catch (requestError) {
      setBookingError(requestError.message);
    } finally {
      setBookingActionIds((current) => current.filter((bookingId) => bookingId !== id));
    }
  }

  async function handleViewReceipt(id) {
    setBookingError("");
    try {
      const result = await getBookingReceipt(id);
      setReceipt(result.receipt);
      setActivePage("receipt");
    } catch (requestError) {
      setBookingError(requestError.message);
    }
  }

  async function handleReviewSubmit(event, id) {
    event.preventDefault();
    setBookingError("");
    setBookingNotice("");
    if (bookingActionIds.includes(id)) return;
    const formData = new FormData(event.currentTarget);
    setBookingActionIds((current) => [...current, id]);
    try {
      await createBookingReview(id, {
        rating: Number(formData.get("rating")),
        comment: formData.get("comment")
      });
      const [bookingResult, providerResult] = await Promise.all([
        listBookings(),
        listVerifiedProviders()
      ]);
      setBookings(bookingResult.bookings);
      setVerifiedProviders(providerResult.providers);
      setBookingNotice("Thank you — your review has been saved.");
    } catch (requestError) {
      setBookingError(requestError.message);
    } finally {
      setBookingActionIds((current) => current.filter((bookingId) => bookingId !== id));
    }
  }

  async function handleAvailabilityCreate(event) {
    event.preventDefault();
    setBookingError("");
    const startsAt = new Date(availabilityStart);
    if (!availabilityStart || Number.isNaN(startsAt.getTime())) {
      setBookingError("Choose a valid date and time for the slot.");
      return;
    }
    setAvailabilityLoading(true);
    try {
      await createAvailabilitySlot(startsAt.toISOString());
      setAvailabilityStart("");
      const result = await listMyAvailability();
      setMyAvailability(result.slots);
      setBookingNotice("Your one-hour availability slot is published.");
    } catch (requestError) {
      setBookingError(requestError.message);
    } finally {
      setAvailabilityLoading(false);
    }
  }

  async function handleAvailabilityDelete(id) {
    setBookingError("");
    try {
      await deleteAvailabilitySlot(id);
      const result = await listMyAvailability();
      setMyAvailability(result.slots);
      setBookingNotice("Availability slot removed.");
    } catch (requestError) {
      setBookingError(requestError.message);
    }
  }

  async function handleFavoriteToggle(providerId) {
    setBookingError("");
    try {
      const result = await toggleProviderFavorite(providerId);
      setVerifiedProviders((current) =>
        current.map((provider) =>
          provider._id === providerId ? { ...provider, isFavorite: result.isFavorite } : provider
        )
      );
    } catch (requestError) {
      setBookingError(requestError.message);
    }
  }

  async function handleRejectBooking(event, id) {
    event.preventDefault();
    const form = event.currentTarget;
    const reason = new FormData(form).get("reason");
    if (typeof reason !== "string" || reason.trim().length < 5 || rejectSaving) return;
    setRejectSaving(true);
    setBookingError("");
    try {
      await rejectBooking(id, reason.trim());
      const result = await listBookings();
      setBookings(result.bookings);
      setRejectingBookingId("");
      setNewJobCount((current) => Math.max(0, current - 1));
      setBookingNotice("The request was declined and shared with the customer.");
    } catch (requestError) {
      setBookingError(requestError.message);
    } finally {
      setRejectSaving(false);
    }
  }

  async function handleOpenBookingChat(id) {
    if (chatBookingId === id) {
      chatBookingIdRef.current = "";
      setChatBookingId("");
      setChatMessages([]);
      return;
    }
    chatBookingIdRef.current = id;
    setChatBookingId(id);
    setChatMessages([]);
    setBookingError("");
    try {
      const result = await listBookingMessages(id);
      if (chatBookingIdRef.current !== id) return;
      setChatMessages(result.messages);
    } catch (requestError) {
      setBookingError(requestError.message);
    }
  }

  async function handleSendBookingMessage(event, id) {
    event.preventDefault();
    const form = event.currentTarget;
    const text = new FormData(form).get("message");
    if (typeof text !== "string" || !text.trim() || chatSending) return;
    setChatSending(true);
    setBookingError("");
    try {
      const result = await sendBookingMessage(id, text.trim());
      setChatMessages((current) =>
        current.some((message) => message._id === result.message._id)
          ? current
          : [...current, result.message]
      );
      form.reset();
    } catch (requestError) {
      setBookingError(requestError.message);
    } finally {
      setChatSending(false);
    }
  }

  async function handleMarkNotificationRead(id) {
    try {
      await markNotificationRead(id);
      const result = await listNotifications();
      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount);
    } catch (requestError) {
      setBookingError(requestError.message);
    }
  }

  async function handleMarkAllNotificationsRead() {
    try {
      await markAllNotificationsRead();
      const result = await listNotifications();
      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount);
    } catch (requestError) {
      setBookingError(requestError.message);
    }
  }

  async function handleAdminFilterSubmit(event) {
    event.preventDefault();
    setBookingError("");
    try {
      setAdminDashboard(await loadAdminDashboard(adminFilters));
    } catch (requestError) {
      setBookingError(requestError.message);
    }
  }

  async function handleAdminUserFilterSubmit(event) {
    event.preventDefault();
    setBookingError("");
    try {
      const result = await listAdminUsers(adminUserFilters);
      setAdminUsers(result.users);
    } catch (requestError) {
      setBookingError(requestError.message);
    }
  }

  async function handleAdminUserBlock(userRecord) {
    setAdminUserSavingId(userRecord._id);
    setBookingError("");
    try {
      const result = await setAdminUserBlocked(userRecord._id, !userRecord.isBlocked);
      setAdminUsers((current) =>
        current.map((item) => (item._id === result.user._id ? result.user : item))
      );
      const logs = await listAuditLogs();
      setAuditLogs(logs.logs);
    } catch (requestError) {
      setBookingError(requestError.message);
    } finally {
      setAdminUserSavingId("");
    }
  }

  async function handleServiceCategoryCreate(event) {
    event.preventDefault();
    setCategorySaving(true);
    setBookingError("");
    try {
      await createServiceCategory(categoryForm);
      setCategoryForm({ name: "", icon: "✳", description: "" });
      const [adminResult, serviceResult, logResult] = await Promise.all([
        listAdminCategories(),
        listServiceCategories(),
        listAuditLogs()
      ]);
      setAdminCategories(adminResult.categories);
      setServiceCategories(serviceResult.categories);
      setAuditLogs(logResult.logs);
    } catch (requestError) {
      setBookingError(requestError.message);
    } finally {
      setCategorySaving(false);
    }
  }

  async function handleServiceCategoryToggle(category) {
    if (typeof category._id !== "string" || !/^[a-f\d]{24}$/i.test(category._id)) {
      setBookingError("Refresh the category list before editing this category.");
      return;
    }
    setBookingError("");
    try {
      await updateServiceCategory(category._id, {
        name: category.name,
        icon: category.icon,
        description: category.description,
        isActive: !category.isActive
      });
      const [adminResult, serviceResult, logResult] = await Promise.all([
        listAdminCategories(),
        listServiceCategories(),
        listAuditLogs()
      ]);
      setAdminCategories(adminResult.categories);
      setServiceCategories(serviceResult.categories);
      setAuditLogs(logResult.logs);
    } catch (requestError) {
      setBookingError(requestError.message);
    }
  }

  async function handleAdminExport(format) {
    setBookingError("");
    setReportLoading(format);
    try {
      await downloadAdminReport(adminFilters, format);
    } catch (requestError) {
      setBookingError(requestError.message);
    } finally {
      setReportLoading("");
    }
  }

  async function handleProviderVerification(id, status) {
    setBookingError("");
    try {
      await verifyProvider(id, status);
      const result = await listPendingProviders();
      setPendingProviders(result.providers);
    } catch (requestError) {
      setBookingError(requestError.message);
    }
  }

  async function handleAdminProviderCreate(event) {
    event.preventDefault();
    setBookingError("");
    setBookingNotice("");
    if (!adminProviderDocument) {
      setBookingError("Upload a provider verification document.");
      return;
    }

    const formData = new FormData();
    Object.entries(adminProviderForm).forEach(([key, value]) => formData.append(key, value));
    formData.append("document", adminProviderDocument);
    setCreatingAdminProvider(true);
    try {
      const result = await createAdminProvider(formData);
      setAdminProviderForm({ username: "", email: "", serviceType: "", city: "", password: "" });
      setAdminProviderDocument(null);
      setAdminProviderFormVersion((version) => version + 1);
      setBookingNotice(`${result.provider.username} was added and is pending verification.`);
      try {
        const pending = await listPendingProviders();
        setPendingProviders(pending.providers);
      } catch (refreshError) {
        setBookingError(`Provider was added, but the pending list could not refresh: ${refreshError.message}`);
      }
    } catch (requestError) {
      setBookingError(requestError.message);
    } finally {
      setCreatingAdminProvider(false);
    }
  }

  async function handleProfileSave(event) {
    event.preventDefault();
    setProfileError("");
    setProfileMessage("");
    setProfileSaving(true);
    try {
      const result = await updateProfile(profileForm.username, profileImage);
      setUser(result.user);
      setProfileImage(null);
      setProfileMessage("Your username and profile image have been updated.");
    } catch (requestError) {
      setProfileError(requestError.message);
    } finally {
      setProfileSaving(false);
    }
  }

  return (
    <Helmet>
      <title>{translate(language, "appTitle")}</title>
    </Helmet>
  );
}