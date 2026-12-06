
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import AuthForm from "./components/AuthForm.jsx";
import BrandMark from "./components/BrandMark.jsx";
import QRCode from "qrcode";
import { Helmet } from "react-helmet-async";
import { translate } from "./i18n.js";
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
  const [language, setLanguage] = useState(() => localStorage.getItem(LANGUAGE_PREFERENCE_KEY) === "ur" ? "ur" : "en");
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
    const refreshBookings = () => listBookings()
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
    const refreshNotifications = () => listNotifications()
      .then((result) => {
        setNotifications(result.notifications);
        setUnreadCount(result.unreadCount);
      })
      .catch((requestError) => setBookingError(requestError.message));
    refreshNotifications();

    const eventsUrl = `${(import.meta.env.VITE_API_URL || "http://localhost:3000/api").replace(/\/$/, "")}/events`;
    const eventSource = new EventSource(eventsUrl, { withCredentials: true });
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
      setChatMessages((current) => current.some((item) => item._id === message._id)
        ? current
        : [...current, message]);
    });
    listen("dashboard:stats", (stats) => {
      if (user.role === "admin") setLiveAdminStats(stats);
    });
    listen("user:status", ({ userId, isBlocked }) => {
      setAdminUsers((current) => current.map((adminUser) =>
        adminUser._id === userId ? { ...adminUser, isBlocked } : adminUser
      ));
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
      setVerifiedProviders((current) => current.map((provider) =>
        provider._id === providerId ? { ...provider, isFavorite: result.isFavorite } : provider
      ));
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
      setChatMessages((current) => current.some((message) => message._id === result.message._id)
        ? current
        : [...current, result.message]);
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
      setAdminUsers((current) => current.map((item) => item._id === result.user._id ? result.user : item));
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

  function openRescheduleForm(id) {
    setReschedulingBookingId((current) => current === id ? "" : id);
    setRescheduleTime("");
  }

  async function handleRescheduleRequest(event, id) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const localDate = formData.get("scheduledAt");
    const newDate = new Date(localDate);
    if (!localDate || Number.isNaN(newDate.getTime()) || newDate <= new Date() || rescheduleLoading) {
      setBookingError("Choose a valid future time.");
      return;
    }

    setRescheduleLoading(true);
    setBookingError("");
    try {
      const result = await requestBookingReschedule(id, { scheduledAt: newDate.toISOString() });
      const bookingResult = await listBookings();
      setBookings(bookingResult.bookings);
      setReschedulingBookingId("");
      setBookingNotice(result.reschedulePending
        ? "Reschedule request sent. The provider needs to approve the new time."
        : "Booking time updated.");
    } catch (requestError) {
      setBookingError(requestError.message);
    } finally {
      setRescheduleLoading(false);
    }
  }

  async function handleRescheduleResponse(event, id) {
    event.preventDefault();
    const decision = event.nativeEvent.submitter?.value;
    const message = new FormData(event.currentTarget).get("message") || "";
    if (!["approve", "reject"].includes(decision) || rescheduleLoading) return;
    setRescheduleLoading(true);
    setBookingError("");
    try {
      const result = await respondToRescheduleRequest(id, decision, String(message));
      const bookingResult = await listBookings();
      setBookings(bookingResult.bookings);
      setBookingNotice(result.warning || `Reschedule request ${decision === "approve" ? "approved" : "declined"}.`);
    } catch (requestError) {
      setBookingError(requestError.message);
    } finally {
      setRescheduleLoading(false);
    }
  }

  function renderBookingRows(items) {
    if (items.length === 0) return <div className="empty-state">No bookings yet.</div>;
    return items.map((booking) => (
      <article className="booking-row" key={booking._id}>
        <div>
          <strong>{booking.trackingNumber}</strong>
          <h3>{booking.serviceType}</h3>
          <p>{booking.address}</p>
        </div>
        <div className="booking-row-status">
          <span className={`status status-${booking.status.toLowerCase().replaceAll(" ", "-")}`}>
            {booking.status}
          </span>
          {booking.paymentStatus === "Paid" && user.role === "customer" && <span className="status status-paid">Paid · PKR {getBookingPrice(booking).toLocaleString()}</span>}
          {user.role === "customer" && booking.status !== "Cancelled" && booking.paymentStatus !== "Paid" && (
            <span className="booking-price">Work price · PKR {getBookingPrice(booking).toLocaleString()}</span>
          )}
          {user.role === "provider" && booking.status === "Requested" && (
            <>
              <button type="button" disabled={bookingActionIds.includes(booking._id)} onClick={() => handleBookingAction(booking._id, "Accept")}>
                {bookingActionIds.includes(booking._id) ? "Accepting..." : "Accept"}
              </button>
              <button type="button" onClick={() => setRejectingBookingId((current) => current === booking._id ? "" : booking._id)}>
                Reject
              </button>
            </>
          )}
          {user.role === "provider" && booking.status === "Accepted" && (
            <button type="button" disabled={bookingActionIds.includes(booking._id)} onClick={() => handleBookingAction(booking._id, "On the way")}>
              {bookingActionIds.includes(booking._id) ? "Updating..." : "On the way"}
            </button>
          )}
          {user.role === "provider" && booking.status === "On the way" && (
            <button type="button" disabled={bookingActionIds.includes(booking._id)} onClick={() => handleBookingAction(booking._id, "In Progress")}>
              {bookingActionIds.includes(booking._id) ? "Updating..." : "Start job"}
            </button>
          )}
          {user.role === "provider" && booking.status === "In Progress" && (
            <button type="button" disabled={bookingActionIds.includes(booking._id)} onClick={() => handleBookingAction(booking._id, "Completed")}>
              {bookingActionIds.includes(booking._id) ? "Updating..." : "Complete"}
            </button>
          )}
          {user.role === "customer" && ["Requested", "Accepted"].includes(booking.status) && (
            <button type="button" disabled={bookingActionIds.includes(booking._id)} onClick={() => handleBookingAction(booking._id, "Cancelled")}>
              {bookingActionIds.includes(booking._id) ? "Updating..." : "Cancel"}
            </button>
          )}
          {user.role === "customer" && ["Requested", "Accepted"].includes(booking.status) && (
            booking.rescheduleRequest?.status === "pending"
              ? <span className="reschedule-pending-label">Awaiting provider approval</span>
              : <button type="button" onClick={() => openRescheduleForm(booking._id)}>
                {reschedulingBookingId === booking._id ? "Close reschedule" : "Reschedule"}
              </button>
          )}
          {user.role === "customer" && booking.status === "Completed" && booking.paymentStatus !== "Paid" && (
            <button className="wallet-payment-button" type="button" disabled={bookingActionIds.includes(booking._id)} onClick={() => handlePayBooking(booking._id)}>
              {bookingActionIds.includes(booking._id) ? "Processing..." : `Pay from wallet · PKR ${(booking.paymentAmount || 2500).toLocaleString()}`}
            </button>
          )}
          {user.role === "customer" && booking.paymentStatus === "Paid" && (
            <button type="button" onClick={() => handleViewReceipt(booking._id)}>View receipt</button>
          )}
        </div>
        {user.role === "provider" && booking.status === "Requested" && rejectingBookingId === booking._id && (
          <form className="booking-reject-form" onSubmit={(event) => handleRejectBooking(event, booking._id)}>
            <label>Reason for declining
              <input name="reason" minLength="5" maxLength="500" placeholder="Briefly explain why you cannot take this job" required />
            </label>
            <button type="submit" disabled={rejectSaving}>{rejectSaving ? "Sending..." : "Send rejection"}</button>
          </form>
        )}
        {user.role === "customer" && reschedulingBookingId === booking._id && (
          <form className="booking-reschedule-form" onSubmit={(event) => handleRescheduleRequest(event, booking._id)}>
            <label>New date and time
              <input
                type="datetime-local"
                name="scheduledAt"
                min={toLocalDateTimeInput(Date.now() + 60 * 60 * 1000)}
                value={rescheduleTime}
                onChange={(event) => setRescheduleTime(event.target.value)}
                required
              />
            </label>
            <button type="submit" disabled={rescheduleLoading}>{rescheduleLoading ? "Sending..." : "Request new time"}</button>
          </form>
        )}
        {user.role === "provider" && booking.rescheduleRequest?.status === "pending" && (
          <form className="booking-reschedule-response" onSubmit={(event) => handleRescheduleResponse(event, booking._id)}>
            <p>Customer requested <strong>{new Date(booking.rescheduleRequest.scheduledAt).toLocaleString()}</strong>.</p>
            <label>Message to customer (optional)
              <input name="message" maxLength="500" placeholder="Add a short reply" />
            </label>
            <button type="submit" value="approve" disabled={rescheduleLoading}>Approve</button>
            <button type="submit" value="reject" disabled={rescheduleLoading}>Decline</button>
          </form>
        )}
        {user.role === "customer" && booking.status === "Completed" && (
          <div className="booking-review-block">
            {booking.review?.rating ? (
              <p className="saved-review"><strong>Your review:</strong> {"★".repeat(booking.review.rating)}{"☆".repeat(5 - booking.review.rating)}{booking.review.comment ? ` · ${booking.review.comment}` : ""}</p>
            ) : (
              <form className="booking-review-form" onSubmit={(event) => handleReviewSubmit(event, booking._id)}>
                <label>Rate your provider
                  <select name="rating" defaultValue="5">
                    {[5, 4, 3, 2, 1].map((rating) => <option value={rating} key={rating}>{rating} {rating === 1 ? "star" : "stars"}</option>)}
                  </select>
                </label>
                <label>Comment (optional)
                  <input name="comment" maxLength="1000" placeholder="Share a little feedback" />
                </label>
                <button type="submit" disabled={bookingActionIds.includes(booking._id)}>
                  {bookingActionIds.includes(booking._id) ? "Saving..." : "Submit review"}
                </button>
              </form>
            )}
          </div>
        )}
        {booking.provider && (
          <div className="booking-chat-block">
            <button type="button" className="booking-chat-toggle" onClick={() => handleOpenBookingChat(booking._id)}>
              {chatBookingId === booking._id ? "Close chat" : "Chat with provider"}
            </button>
            {chatBookingId === booking._id && (
              <section className="booking-chat" aria-label={`Chat for ${booking.trackingNumber}`}>
                <ol className="booking-chat-messages">
                  {chatMessages.map((message) => (
                    <li className={message.sender?._id === user.id ? "own-message" : ""} key={message._id}>
                      <strong>{message.sender?.username || "Sahulat user"}</strong>
                      <p>{message.text}</p>
                      <time>{new Date(message.sentAt).toLocaleString()}</time>
                    </li>
                  ))}
                  {chatMessages.length === 0 && <li className="chat-empty">No messages yet. Send a message to get started.</li>}
                </ol>
                <form onSubmit={(event) => handleSendBookingMessage(event, booking._id)}>
                  <input name="message" maxLength="1000" placeholder="Write a message..." aria-label="Message" required />
                  <button type="submit" disabled={chatSending}>{chatSending ? "Sending..." : "Send"}</button>
                </form>
              </section>
            )}
          </div>
        )}
        {booking.statusHistory?.length > 0 && (
          <details className="booking-history">
            <summary>Status history</summary>
            <ol>
              {booking.statusHistory.map((entry, index) => (
                <li key={`${entry.status}-${entry.changedAt}-${index}`}>
                  <strong>{entry.status}</strong>
                  <time>{new Date(entry.changedAt).toLocaleString()}</time>
                </li>
              ))}
            </ol>
          </details>
        )}
      </article>
    ));
  }

  const t = (key) => translate(language, key);
  const navigationItems = user?.role === "customer"
    ? [["overview", t("Overview"), "⌂"], ["browse", t("Find a service"), "✳"], ["bookings", t("Bookings"), "▦"], ["profile", t("Edit profile"), "⚙"]]
    : user?.role === "provider"
      ? [["overview", t("Overview"), "⌂"], ["bookings", t("Find jobs"), "✳"], ["availability", t("Availability"), "◷"], ["earnings", t("Earnings"), "$"], ["profile", t("Edit profile"), "⚙"]]
      : [["overview", t("Overview"), "⌂"], ["admin", t("Marketplace"), "▤"], ["providers", t("Providers"), "✓"], ["bookings", t("Bookings"), "▦"], ["profile", t("Edit profile"), "⚙"]];
  const pageLabels = Object.fromEntries(navigationItems.map(([page, label]) => [page, label]));
  const activePageLabel = pageLabels[activePage] || t(activePage === "new-booking" ? "Book a service" : "Overview");
  const filteredVerifiedProviders = verifiedProviders.filter((provider) => {
    const search = providerFilters.search.trim().toLowerCase();
    const serviceType = provider.providerProfile?.serviceType || "";
    const city = provider.providerProfile?.city || "";
    const matchesSearch = !search ||
      `${provider.username} ${serviceType} ${city}`.toLowerCase().includes(search);
    const matchesService = !providerFilters.service || serviceType === providerFilters.service;
    const matchesRating = provider.averageRating >= Number(providerFilters.minRating);
    const matchesPrice = !providerFilters.maxPrice ||
      (SERVICE_PRICES[serviceType] || Number.MAX_SAFE_INTEGER) <= Number(providerFilters.maxPrice);
    const matchesFavorite = !providerFilters.favoritesOnly || provider.isFavorite;
    return matchesSearch && matchesService && matchesRating && matchesPrice && matchesFavorite;
  });
  const pageTitle = trackingToken
    ? "Booking tracking | Sahulat"
    : user
      ? `${activePageLabel} | Sahulat`
      : `${mode === "signup" ? "Create account" : "Sign in"} | Sahulat`;

  function renderServiceCards(cards) {
    return (
      <div className="service-grid">
        {cards.map((service) => (
          <article className="service-card" key={service.name}>
            <span className="service-icon" aria-hidden="true">{service.icon}</span>
            <h3>{service.name}</h3>
            <p>{service.description}</p>
            <button type="button" onClick={() => {
              setBookingForm((current) => ({
                ...current,
                serviceType: service.name,
                providerId: "",
                availabilitySlotId: "",
                scheduledAt: ""
              }));
              setActivePage("new-booking");
            }}>
              Book a service <span aria-hidden="true">→</span>
            </button>
          </article>
        ))}
      </div>
    );
  }

  if (trackingToken) {
    return (
      <main className="page-shell" data-theme={theme} lang={language === "ur" ? "ur" : "en"} dir={language === "ur" ? "rtl" : "ltr"}>
        <Helmet>
          <title>{pageTitle}</title>
          <meta name="description" content="View a Sahulat booking's current status and history." />
        </Helmet>
        <section className="public-tracking-card">
          <div className="tracking-card-heading">
            <BrandMark />
            <button
              className="theme-toggle dashboard-theme-toggle"
              type="button"
              onClick={() => setTheme((current) => current === "light" ? "dark" : "light")}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            >
              {t(theme === "light" ? "Dark mode" : "Light mode")}
            </button>
            <button className="language-toggle" type="button" onClick={() => setLanguage((current) => current === "en" ? "ur" : "en")}>
              {language === "en" ? "اردو" : "English"}
            </button>
          </div>
          <p className="eyebrow">SAHULAT BOOKING TRACKER</p>
          <h1>Booking status</h1>
          {trackingError ? (
            <p className="form-error" role="alert">{trackingError}</p>
          ) : !publicTracking ? (
            <p className="simulated-note">Loading the latest booking status…</p>
          ) : (
            <>
              <div className="tracking-summary">
                <span className={`status status-${publicTracking.status.toLowerCase().replaceAll(" ", "-")}`}>
                  {publicTracking.status}
                </span>
                <strong>{publicTracking.trackingNumber}</strong>
                <span>{publicTracking.serviceType}</span>
                <span>Scheduled {new Date(publicTracking.scheduledAt).toLocaleString()}</span>
              </div>
              <h2>Status history</h2>
              <ol className="tracking-history">
                {publicTracking.statusHistory.map((entry, index) => (
                  <li key={`${entry.status}-${entry.changedAt}-${index}`}>
                    <span className="tracking-history-dot" />
                    <div><strong>{entry.status}</strong><time>{new Date(entry.changedAt).toLocaleString()}</time></div>
                  </li>
                ))}
              </ol>
              <p className="simulated-note">Updates refresh automatically every 30 seconds. No address or payment details are shown.</p>
            </>
          )}
          <a className="tracking-home-link" href={window.location.pathname}>Go to Sahulat</a>
        </section>
      </main>
    );
  }

  if (user) {
    return (
      <main className="dashboard-app" data-theme={theme} lang={language === "ur" ? "ur" : "en"} dir={language === "ur" ? "rtl" : "ltr"}>
        <Helmet>
          <title>{pageTitle}</title>
          <meta name="description" content="Manage Sahulat services, bookings and your account." />
        </Helmet>
        <aside className="dashboard-sidebar">
          <div className="sidebar-brand"><BrandMark /></div>
          <div className="workspace-switcher">
            <span className="workspace-avatar">S</span>
            <span><strong>Sahulat Services</strong><small>Everyday help, thoughtfully.</small></span>
            <span className="workspace-chevron" aria-hidden="true">⌄</span>
          </div>
          <p className="sidebar-section-label">WORKSPACE</p>
          <nav className="dashboard-nav" aria-label="Dashboard pages">
            {navigationItems.map(([page, label, icon]) => (
              <button
                className={activePage === page ? "dashboard-nav-item active" : "dashboard-nav-item"}
                key={page}
                type="button"
                onClick={() => {
                  setActivePage(page);
                  if (page === "bookings" && user.role === "provider") setNewJobCount(0);
                  setBookingError("");
                  setBookingNotice("");
                  setProfileError("");
                  setProfileMessage("");
                }}
              >
                <span className="nav-icon" aria-hidden="true">{icon}</span>{label}
                {page === "notifications" && unreadCount > 0 && <span className="notification-count">{unreadCount}</span>}
                {page === "bookings" && user.role === "provider" && newJobCount > 0 && (
                  <span className="notification-count">{newJobCount}</span>
                )}
              </button>
            ))}
          </nav>
          <div className="sidebar-help">
            <span className="help-mark" aria-hidden="true">✳</span>
            <strong>{t("Here for you")}</strong>
            <p>{t("Need a hand? Your Sahulat team is just a message away.")}</p>
            <span className="help-note">{t("We’re happy to help")} <span aria-hidden="true">→</span></span>
          </div>
          <button className="sidebar-signout" type="button" onClick={handleSignOut}>
            <span aria-hidden="true">↪</span> {t("Sign out")}
          </button>
        </aside>

        <div className="dashboard-workspace">
          <header className="dashboard-topbar">
            <div className="dashboard-breadcrumb">
              <span>{t("Sahulat Services")}</span><span aria-hidden="true">/</span><strong>{activePageLabel}</strong>
            </div>
            <div className="topbar-actions">
              <span className="topbar-date">
                {new Intl.DateTimeFormat(language === "ur" ? "ur-PK" : "en", { weekday: "short", month: "short", day: "numeric" }).format(new Date())}
              </span>
              <button
                className="theme-toggle dashboard-theme-toggle"
                type="button"
                onClick={() => setTheme((current) => current === "light" ? "dark" : "light")}
                aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              >
                <span aria-hidden="true">{theme === "light" ? "☾" : "☼"}</span>
                {t(theme === "light" ? "Dark mode" : "Light mode")}
              </button>
              <button className="language-toggle" type="button" onClick={() => setLanguage((current) => current === "en" ? "ur" : "en")}>
                {language === "en" ? "اردو" : "English"}
              </button>
              <div className="notification-menu-wrap">
                <button
                  className="topbar-icon-button notification-button"
                  type="button"
                  aria-label={`${t("Notifications")}${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
                  aria-expanded={notificationsOpen}
                  onClick={() => setNotificationsOpen((open) => !open)}
                >
                  ♧{unreadCount > 0 && <span>{unreadCount}</span>}
                </button>
                {notificationsOpen && (
                  <section className="notification-popover" aria-label={t("Recent notifications")}>
                    <div className="notification-popover-heading">
                      <strong>{t("Notifications")}</strong>
                      {unreadCount > 0 && <button type="button" onClick={handleMarkAllNotificationsRead}>{t("Mark all read")}</button>}
                    </div>
                    {notifications.length === 0 ? (
                      <p className="notification-popover-empty">{t("You’re all caught up.")}</p>
                    ) : notifications.slice(0, 6).map((notification) => (
                      <article className={`notification-popover-row${notification.readAt ? " read" : ""}`} key={notification._id}>
                        <span className="notification-indicator" aria-hidden="true" />
                        <div>
                          <p>{notification.message}</p>
                          <time>{new Date(notification.createdAt).toLocaleString()}</time>
                        </div>
                        {!notification.readAt && (
                          <button type="button" aria-label="Mark notification as read" onClick={() => handleMarkNotificationRead(notification._id)}>✓</button>
                        )}
                      </article>
                    ))}
                  </section>
                )}
              </div>
              <button className="topbar-user" type="button" onClick={() => setActivePage("profile")}>
                <span className="user-avatar">
                  {user.avatarUrl ? <img src={user.avatarUrl} alt="" /> : user.username.slice(0, 1).toUpperCase()}
                </span>
                <span><strong>{user.username}</strong><small>{user.role}</small></span>
                <span className="workspace-chevron" aria-hidden="true">⌄</span>
              </button>
            </div>
          </header>

          <div className="dashboard-body">
            <main className="dashboard-main" aria-live="polite">
              {user.role === "provider" && user.providerProfile?.verificationStatus === "pending" && (
                <div className="notice-banner">{t("Your provider profile is awaiting admin verification.")}</div>
              )}
              {bookingError && <p className="form-error" role="alert">{bookingError}</p>}
              {bookingNotice && <p className="notice-banner" role="status">{bookingNotice}</p>}

              {activePage === "overview" && (
                <>
                  <section className="welcome-hero">
                    <div className="hero-copy">
                      <p className="eyebrow">{t("YOUR SAHULAT SPACE")}</p>
                      <h1>{t("Good to see you,")} {user.username}.</h1>
                      <p>{user.role === "provider" ? t("Here’s what’s happening with your services today.") : t("Let’s make everyday life a little easier.")}</p>
                      <button type="button" onClick={() => setActivePage(user.role === "provider" ? "bookings" : "browse")}>
                        {t(user.role === "provider" ? "Find a job" : "Find a service")} <span aria-hidden="true">→</span>
                      </button>
                    </div>
                    <div className="hero-art" aria-hidden="true">
                      <span className="hero-sun" /><span className="hero-stem stem-one" /><span className="hero-stem stem-two" /><span className="hero-leaf leaf-one" /><span className="hero-leaf leaf-two" /><span className="hero-vase" />
                    </div>
                  </section>

                  <section className="next-step-card">
                    <div>
                      <p className="eyebrow">{t("YOUR NEXT STEP")}</p>
                      <h2>{t(user.role === "provider" ? "Pick up a new job." : "Make time for you.")}</h2>
                      <p>{user.role === "provider" ? `${bookings.filter((booking) => booking.status === "Requested").length} new requests are ready to explore.` : "A quick visit today can make tomorrow feel better."}</p>
                    </div>
                    <button type="button" onClick={() => setActivePage(user.role === "provider" ? "bookings" : "browse")}>
                      {t(user.role === "provider" ? "Explore jobs" : "Explore services")} <span aria-hidden="true">→</span>
                    </button>
                  </section>

                  {user.role === "customer" && bookings.some((booking) => ["Accepted", "On the way", "In Progress", "Completed"].includes(booking.status)) && (
                    <section className="customer-price-summary">
                      <div className="section-heading">
                        <div><p className="eyebrow">CONFIRMED WORK</p><h2>Work price</h2></div>
                        <button type="button" onClick={() => setActivePage("bookings")}>View bookings <span aria-hidden="true">→</span></button>
                      </div>
                      {bookings
                        .filter((booking) => ["Accepted", "On the way", "In Progress", "Completed"].includes(booking.status))
                        .slice(0, 3)
                        .map((booking) => (
                          <article className="customer-price-row" key={booking._id}>
                            <div><strong>{booking.serviceType}</strong><small>{booking.trackingNumber} · {booking.status}</small></div>
                            <strong>PKR {getBookingPrice(booking).toLocaleString()}</strong>
                          </article>
                        ))}
                    </section>
                  )}

                  {user.role === "customer" && (
                    <section className="service-section">
                      <div className="section-heading">
                        <div><p className="eyebrow">{t("A GOOD PLACE TO START")}</p><h2>{t("Services for everyday life")}</h2></div>
                        <button type="button" onClick={() => setActivePage("browse")}>{t("Browse all")} <span aria-hidden="true">→</span></button>
                      </div>
                      {renderServiceCards(serviceCategories.slice(0, 3))}
                    </section>
                  )}

                  <section className="overview-bookings">
                    <div className="section-heading">
                      <div><p className="eyebrow">YOUR ACTIVITY</p><h2>{user.role === "provider" ? "Recent jobs" : "Recent bookings"}</h2></div>
                      <button type="button" onClick={() => setActivePage("bookings")}>View all <span aria-hidden="true">→</span></button>
                    </div>
                    {renderBookingRows(bookings.slice(0, 3))}
                  </section>
                </>
              )}

              {activePage === "browse" && user.role === "customer" && (
                <>
                <section className="service-section page-section">
                  <div className="section-heading"><div><p className="eyebrow">FIND THE HELP YOU NEED</p><h1>Browse services</h1></div></div>
                  {renderServiceCards(serviceCategories)}
                </section>
                <section className="service-section page-section">
                  <div className="section-heading"><div><p className="eyebrow">SAHULAT VERIFIED</p><h2>Trusted providers</h2></div></div>
                  <div className="provider-filter-form">
                    <label>{t("Search providers")}
                      <input
                        value={providerFilters.search}
                        onChange={(event) => setProviderFilters((current) => ({ ...current, search: event.target.value }))}
                        placeholder="Name, service or city"
                      />
                    </label>
                    <label>Category
                      <select value={providerFilters.service} onChange={(event) => setProviderFilters((current) => ({ ...current, service: event.target.value }))}>
                        <option value="">All categories</option>
                        {serviceCategories.map((service) => <option key={service.name}>{service.name}</option>)}
                      </select>
                    </label>
                    <label>{t("Minimum rating")}
                      <select value={providerFilters.minRating} onChange={(event) => setProviderFilters((current) => ({ ...current, minRating: event.target.value }))}>
                        <option value="0">Any rating</option>
                        {[4, 3, 2, 1].map((rating) => <option value={rating} key={rating}>{rating}+ stars</option>)}
                      </select>
                    </label>
                    <label>{t("Maximum service price")}
                      <select value={providerFilters.maxPrice} onChange={(event) => setProviderFilters((current) => ({ ...current, maxPrice: event.target.value }))}>
                        <option value="">Any price</option>
                        {[2000, 2500, 3000].map((price) => <option value={price} key={price}>PKR {price.toLocaleString()}</option>)}
                      </select>
                    </label>
                    <label className="favorite-filter">
                      <input
                        type="checkbox"
                        checked={providerFilters.favoritesOnly}
                        onChange={(event) => setProviderFilters((current) => ({ ...current, favoritesOnly: event.target.checked }))}
                      />
                      {t("Favorites only")}
                    </label>
                  </div>
                  {verifiedProviders.length === 0 ? (
                    <div className="empty-state">No verified providers are listed yet.</div>
                  ) : filteredVerifiedProviders.length === 0 ? (
                    <div className="empty-state">No providers match these filters.</div>
                  ) : (
                    <div className="verified-provider-grid">
                      {filteredVerifiedProviders.map((provider) => (
                        <article className="verified-provider-card" key={provider._id}>
                          <span className="provider-avatar">
                            {provider.avatarUrl ? <img src={provider.avatarUrl} alt="" /> : provider.username.slice(0, 1).toUpperCase()}
                          </span>
                          <span className="verified-badge">✓ Verified</span>
                          <button
                            type="button"
                            className={`favorite-provider-button${provider.isFavorite ? " is-favorite" : ""}`}
                            aria-label={provider.isFavorite ? "Remove from favorites" : "Add to favorites"}
                            onClick={() => handleFavoriteToggle(provider._id)}
                          >
                            {provider.isFavorite ? "★ Saved" : "☆ Favorite"}
                          </button>
                          <h3>{provider.username}</h3>
                          <p>{provider.providerProfile.serviceType} · {provider.providerProfile.city}</p>
                          <p className="provider-rating" aria-label={`${provider.averageRating} out of 5 stars, ${provider.reviewCount} reviews`}>
                            <span aria-hidden="true">★</span> {provider.reviewCount ? provider.averageRating.toFixed(1) : "New"} · {provider.reviewCount} {provider.reviewCount === 1 ? "review" : "reviews"}
                          </p>
                          <button type="button" onClick={() => {
                            setBookingForm((current) => ({
                              ...current,
                              serviceType: provider.providerProfile.serviceType,
                              providerId: provider._id,
                              availabilitySlotId: "",
                              scheduledAt: ""
                            }));
                            setActivePage("new-booking");
                          }}>Request this service <span aria-hidden="true">→</span></button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
                </>
              )}

              {activePage === "admin" && user.role === "admin" && (
                <section className="page-section">
                  <div className="section-heading">
                    <div><p className="eyebrow">MARKETPLACE ANALYTICS</p><h1>Admin dashboard</h1></div>
                  </div>
                  <form className="admin-filter-form" onSubmit={handleAdminFilterSubmit}>
                    <label>Search
                      <input value={adminFilters.search} onChange={(event) => setAdminFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Tracking number, service, address" />
                    </label>
                    <label>Status
                      <select value={adminFilters.status} onChange={(event) => setAdminFilters((current) => ({ ...current, status: event.target.value }))}>
                        <option value="">All statuses</option>
                        {["Requested", "Accepted", "On the way", "In Progress", "Completed", "Cancelled"].map((status) => <option key={status}>{status}</option>)}
                      </select>
                    </label>
                    <label>Category
                      <select value={adminFilters.category} onChange={(event) => setAdminFilters((current) => ({ ...current, category: event.target.value }))}>
                        <option value="">All categories</option>
                        {serviceCategories.map((service) => <option key={service.name}>{service.name}</option>)}
                      </select>
                    </label>
                    <label>Area
                      <input value={adminFilters.area} onChange={(event) => setAdminFilters((current) => ({ ...current, area: event.target.value }))} placeholder="Search area" />
                    </label>
                    <button className="submit-button" type="submit">{t("Apply filters")}</button>
                  </form>
                  <div className="admin-export-actions" aria-label="Export booking reports">
                    <span>Export matching bookings</span>
                    <button type="button" disabled={Boolean(reportLoading)} onClick={() => handleAdminExport("csv")}>
                      {reportLoading === "csv" ? "Preparing CSV..." : "Download CSV"}
                    </button>
                    <button type="button" disabled={Boolean(reportLoading)} onClick={() => handleAdminExport("pdf")}>
                      {reportLoading === "pdf" ? "Preparing PDF..." : "Download PDF"}
                    </button>
                  </div>
                  <div className="admin-summary-grid">
                    <article><span>Total bookings</span><strong>{liveAdminStats?.totalBookings ?? adminDashboard?.bookings.length ?? 0}</strong></article>
                    <article><span>Active bookings now</span><strong>{liveAdminStats?.activeBookings ?? 0}</strong></article>
                    <article><span>Verified providers</span><strong>{liveAdminStats?.verifiedProviders ?? 0}</strong></article>
                    <article><span>Simulated revenue</span><strong>PKR {(adminDashboard?.summary.revenue || 0).toLocaleString()}</strong></article>
                    <article><span>Pending providers</span><strong>{pendingProviders.length}</strong></article>
                  </div>
                  <Suspense fallback={<p className="simulated-note">Loading analytics charts…</p>}>
                    <AdminAnalyticsCharts
                      byStatus={adminDashboard?.summary.byStatus || []}
                      byCategory={adminDashboard?.summary.byCategory || []}
                    />
                  </Suspense>
                  <article className="admin-chart-card">
                    <h2>Bookings by area</h2>
                    {(adminDashboard?.summary.byArea || []).map((item) => <div className="admin-list-row" key={item._id}><span>{item._id}</span><strong>{item.count}</strong></div>)}
                    {(adminDashboard?.summary.byArea || []).length === 0 && <p className="simulated-note">No area data for these filters.</p>}
                  </article>
                  <section className="admin-booking-list">
                    <div className="section-heading"><h2>Matching bookings</h2><span className="page-count">Up to 100 results</span></div>
                    {renderBookingRows(adminDashboard?.bookings || [])}
                  </section>
                  <section className="admin-management-grid">
                    <article className="admin-chart-card">
                      <div className="section-heading"><h2>Services and categories</h2></div>
                      <form className="admin-category-form" onSubmit={handleServiceCategoryCreate}>
                        <label>Category name
                          <input value={categoryForm.name} maxLength="80" onChange={(event) => setCategoryForm((current) => ({ ...current, name: event.target.value }))} required />
                        </label>
                        <label>Icon
                          <input value={categoryForm.icon} maxLength="8" onChange={(event) => setCategoryForm((current) => ({ ...current, icon: event.target.value }))} />
                        </label>
                        <label>Description
                          <input value={categoryForm.description} maxLength="240" onChange={(event) => setCategoryForm((current) => ({ ...current, description: event.target.value }))} />
                        </label>
                        <button className="submit-button" type="submit" disabled={categorySaving}>{categorySaving ? "Adding..." : "Add category"}</button>
                      </form>
                      <div className="admin-management-list">
                        {adminCategories.map((category) => (
                          <article className="admin-management-row" key={category._id}>
                            <span aria-hidden="true">{category.icon || "✳"}</span>
                            <div><strong>{category.name}</strong><small>{category.description || "No description"}</small></div>
                            <button type="button" onClick={() => handleServiceCategoryToggle(category)}>{category.isActive ? "Disable" : "Enable"}</button>
                          </article>
                        ))}
                      </div>
                    </article>
                    <article className="admin-chart-card">
                      <div className="section-heading"><h2>Users</h2><span className="page-count">Up to 100 results</span></div>
                      <form className="admin-user-filter-form" onSubmit={handleAdminUserFilterSubmit}>
                        <label>Search users
                          <input value={adminUserFilters.search} onChange={(event) => setAdminUserFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Username or email" />
                        </label>
                        <label>Role
                          <select value={adminUserFilters.role} onChange={(event) => setAdminUserFilters((current) => ({ ...current, role: event.target.value }))}>
                            <option value="">All roles</option>
                            <option value="customer">Customers</option>
                            <option value="provider">Providers</option>
                          </select>
                        </label>
                        <label>Account status
                          <select value={adminUserFilters.status} onChange={(event) => setAdminUserFilters((current) => ({ ...current, status: event.target.value }))}>
                            <option value="">All statuses</option>
                            <option value="active">Active</option>
                            <option value="blocked">Blocked</option>
                          </select>
                        </label>
                        <button type="submit">Search</button>
                      </form>
                      <div className="admin-management-list">
                        {adminUsers.map((adminUser) => (
                          <article className="admin-management-row" key={adminUser._id}>
                            <span className="admin-user-avatar">{adminUser.username.slice(0, 1).toUpperCase()}</span>
                            <div>
                              <strong>{adminUser.username} · {adminUser.role}</strong>
                              <small>{adminUser.email}{adminUser.role === "provider" ? ` · ${adminUser.providerProfile?.serviceType || "No service"}` : ""}</small>
                            </div>
                            <button
                              type="button"
                              disabled={adminUserSavingId === adminUser._id}
                              onClick={() => handleAdminUserBlock(adminUser)}
                            >
                              {adminUserSavingId === adminUser._id ? "Saving..." : adminUser.isBlocked ? "Unblock" : "Block"}
                            </button>
                          </article>
                        ))}
                        {adminUsers.length === 0 && <p className="simulated-note">No matching users.</p>}
                      </div>
                    </article>
                  </section>
                  <section className="admin-chart-card admin-audit-log">
                    <div className="section-heading"><h2>Admin audit log</h2><span className="page-count">Latest 100 actions</span></div>
                    <div className="admin-management-list">
                      {auditLogs.map((entry) => (
                        <article className="admin-management-row" key={entry._id}>
                          <span aria-hidden="true">◷</span>
                          <div>
                            <strong>{entry.action.replaceAll(".", " ")}</strong>
                            <small>
                              {entry.actor?.username || "Unknown admin"} · {entry.targetType}
                              {entry.details?.username || entry.details?.name || entry.details?.trackingNumber
                                ? ` · ${entry.details.username || entry.details.name || entry.details.trackingNumber}`
                                : ""}
                              {" · "}{new Date(entry.createdAt).toLocaleString()}
                            </small>
                          </div>
                        </article>
                      ))}
                      {auditLogs.length === 0 && <p className="simulated-note">No admin actions have been recorded yet.</p>}
                    </div>
                  </section>
                </section>
              )}

              {activePage === "bookings" && (
                <section className="page-section">
                  <div className="section-heading">
                    <div><p className="eyebrow">{user.role === "provider" ? "YOUR WORKSPACE" : "YOUR SAHULAT ACTIVITY"}</p><h1>{user.role === "provider" ? "Jobs and requests" : "Bookings"}</h1></div>
                    <span className="page-count">{bookings.length} total</span>
                  </div>
                  {renderBookingRows(bookings)}
                </section>
              )}

              {activePage === "availability" && user.role === "provider" && (
                <section className="page-section">
                  <div className="section-heading">
                    <div><p className="eyebrow">YOUR SCHEDULE</p><h1>Availability</h1></div>
                  </div>
                  {user.providerProfile?.verificationStatus !== "verified" ? (
                    <div className="notice-banner">You can publish availability after your provider profile is verified.</div>
                  ) : (
                    <>
                      <form className="availability-form" onSubmit={handleAvailabilityCreate}>
                        <label>Add a one-hour time slot
                          <input
                            type="datetime-local"
                            step="3600"
                            value={availabilityStart}
                            onChange={(event) => setAvailabilityStart(event.target.value)}
                            required
                          />
                        </label>
                        <button className="submit-button" type="submit" disabled={availabilityLoading}>
                          {availabilityLoading ? "Publishing..." : "Publish slot"}
                        </button>
                      </form>
                      <div className="availability-list">
                        <h2>Upcoming slots</h2>
                        {availabilityLoading && myAvailability.length === 0 ? (
                          <p className="simulated-note">Loading availability…</p>
                        ) : myAvailability.length === 0 ? (
                          <div className="empty-state">No upcoming slots. Publish a time so customers can book directly.</div>
                        ) : myAvailability.map((slot) => (
                          <article className="availability-row" key={slot._id}>
                            <div>
                              <strong>{new Date(slot.startsAt).toLocaleString()}</strong>
                              <span>{new Date(slot.startsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} – {new Date(slot.endsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
                            </div>
                            <span className={`status ${slot.status === "booked" ? "status-accepted" : "status-requested"}`}>
                              {slot.status === "booked" ? "Booked" : "Available"}
                            </span>
                            {slot.status === "available" && (
                              <button type="button" onClick={() => handleAvailabilityDelete(slot._id)}>Remove</button>
                            )}
                          </article>
                        ))}
                      </div>
                    </>
                  )}
                </section>
              )}

              {activePage === "earnings" && user.role === "provider" && (
                <section className="page-section">
                  <div className="section-heading">
                    <div><p className="eyebrow">COMPLETED WORK</p><h1>Earnings summary</h1></div>
                  </div>
                  <p className="simulated-note">Totals include paid, completed bookings from the Sahulat Wallet (simulated payment).</p>
                  <div className="earnings-summary-grid">
                    {[
                      ["Today", providerEarnings?.today],
                      ["This week", providerEarnings?.thisWeek],
                      ["This month", providerEarnings?.thisMonth]
                    ].map(([label, total]) => (
                      <article key={label}>
                        <span>{label}</span>
                        <strong>PKR {Number(total?.amount || 0).toLocaleString()}</strong>
                        <small>{total?.bookings || 0} paid {total?.bookings === 1 ? "booking" : "bookings"}</small>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {activePage === "receipt" && receipt && (
                <section className="page-section">
                  <div className="section-heading"><div><p className="eyebrow">SAHULAT WALLET</p><h1>Payment receipt</h1></div></div>
                  <article className="receipt-card">
                    <div className="receipt-success">✓</div>
                    <p className="eyebrow">PAYMENT COMPLETE</p>
                    <h2>{receipt.receiptNumber}</h2>
                    <dl>
                      <div><dt>Booking</dt><dd>{receipt.trackingNumber}</dd></div>
                      <div><dt>Service</dt><dd>{receipt.serviceType}</dd></div>
                      <div><dt>Payment method</dt><dd>{receipt.paymentMethod}</dd></div>
                      <div><dt>Paid on</dt><dd>{new Date(receipt.paidAt).toLocaleString()}</dd></div>
                      <div><dt>Total paid</dt><dd>PKR {Number(receipt.amount).toLocaleString()}</dd></div>
                    </dl>
                    {receiptQrCode && (
                      <div className="receipt-tracking">
                        <img src={receiptQrCode} alt="QR code for public booking tracking" />
                        <div>
                          <strong>Track this booking</strong>
                          <p>Scan the QR code to view status updates without signing in.</p>
                          <a
                            href={`${window.location.pathname}?track=${encodeURIComponent(receipt.publicTrackingToken)}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Open public tracking
                          </a>
                        </div>
                      </div>
                    )}
                    <button className="submit-button" type="button" onClick={() => setActivePage("bookings")}>Back to bookings</button>
                  </article>
                </section>
              )}

              {activePage === "new-booking" && user.role === "customer" && (
                <section className="page-section">
                  <div className="section-heading"><div><p className="eyebrow">BOOK WITH SAHULAT</p><h1>Book a service</h1></div></div>
                  <form className="booking-form" onSubmit={handleCreateBooking}>
                    <div className="booking-form-grid">
                      <label>Service
                        <select value={bookingForm.serviceType} onChange={(event) => setBookingForm((current) => ({
                          ...current,
                          serviceType: event.target.value,
                          providerId: "",
                          availabilitySlotId: "",
                          scheduledAt: ""
                        }))} required>
                          <option value="">Choose a service</option>
                          {serviceCategories.map((service) => <option key={service.name}>{service.name}</option>)}
                        </select>
                      </label>
                      <label>Provider
                        <select value={bookingForm.providerId} onChange={(event) => setBookingForm((current) => ({
                          ...current,
                          providerId: event.target.value,
                          availabilitySlotId: "",
                          scheduledAt: ""
                        }))}>
                          <option value="">No preference — request any provider</option>
                          {verifiedProviders
                            .filter((provider) => !bookingForm.serviceType || (provider.providerProfile.serviceType || "").toLowerCase() === bookingForm.serviceType.toLowerCase())
                            .map((provider) => (
                              <option value={provider._id} key={provider._id}>
                                {provider.username} · {provider.providerProfile.city}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>Address
                        <input value={bookingForm.address} onChange={(event) => setBookingForm((current) => ({ ...current, address: event.target.value }))} placeholder="Service address" required />
                      </label>
                      <label>Area
                        <input value={bookingForm.area} onChange={(event) => setBookingForm((current) => ({ ...current, area: event.target.value }))} placeholder="Neighborhood or city" />
                      </label>
                      {bookingForm.providerId ? (
                        <label>Available one-hour slot
                          <select
                            value={bookingForm.availabilitySlotId}
                            onChange={(event) => {
                              const slot = providerSlots.find((item) => item._id === event.target.value);
                              setBookingForm((current) => ({
                                ...current,
                                availabilitySlotId: event.target.value,
                                scheduledAt: slot?.startsAt || ""
                              }));
                            }}
                            required
                          >
                            <option value="">{providerSlots.length ? "Choose a time" : "No available slots"}</option>
                            {providerSlots.map((slot) => (
                              <option value={slot._id} key={slot._id}>
                                {new Date(slot.startsAt).toLocaleString()}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <label>Date and time
                          <input type="datetime-local" value={bookingForm.scheduledAt} onChange={(event) => setBookingForm((current) => ({ ...current, scheduledAt: event.target.value }))} required />
                        </label>
                      )}
                    </div>
                    <label>Notes
                      <textarea value={bookingForm.notes} onChange={(event) => setBookingForm((current) => ({ ...current, notes: event.target.value }))} placeholder="Add useful details..." rows="3" />
                    </label>
                    <button className="submit-button" type="submit" disabled={Boolean(bookingForm.providerId && !bookingForm.availabilitySlotId)}>{t("Create booking")} <span aria-hidden="true">→</span></button>
                  </form>
                </section>
              )}

              {activePage === "providers" && user.role === "admin" && (
                <section className="page-section provider-verification">
                  <div className="section-heading"><div><p className="eyebrow">MARKETPLACE MANAGEMENT</p><h1>Provider applications</h1></div><span className="page-count">{pendingProviders.length} pending</span></div>
                  <form className="admin-provider-form" key={adminProviderFormVersion} onSubmit={handleAdminProviderCreate}>
                    <h2>Add a service provider</h2>
                    <p className="admin-form-note">New accounts require document review before they can accept jobs. Share the initial password with the provider securely; no invitation email is sent.</p>
                    <div className="admin-provider-grid">
                      <label>Provider name
                        <input value={adminProviderForm.username} onChange={(event) => setAdminProviderForm((current) => ({ ...current, username: event.target.value }))} minLength="2" required />
                      </label>
                      <label>Email address
                        <input type="email" value={adminProviderForm.email} onChange={(event) => setAdminProviderForm((current) => ({ ...current, email: event.target.value }))} required />
                      </label>
                      <label>Service
                        <input value={adminProviderForm.serviceType} onChange={(event) => setAdminProviderForm((current) => ({ ...current, serviceType: event.target.value }))} required />
                      </label>
                      <label>City
                        <input value={adminProviderForm.city} onChange={(event) => setAdminProviderForm((current) => ({ ...current, city: event.target.value }))} required />
                      </label>
                      <label>Initial password
                        <input type="password" autoComplete="new-password" minLength="8" value={adminProviderForm.password} onChange={(event) => setAdminProviderForm((current) => ({ ...current, password: event.target.value }))} required />
                      </label>
                      <label>Verification document
                        <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => setAdminProviderDocument(event.target.files?.[0] || null)} required />
                        <small>PDF, JPG or PNG · up to 5 MB</small>
                      </label>
                    </div>
                    <button className="submit-button" type="submit" disabled={creatingAdminProvider}>
                      {creatingAdminProvider ? "Adding provider..." : "Add provider"}
                    </button>
                  </form>
                  {pendingProviders.length === 0 ? <div className="empty-state">No providers waiting for review.</div> : pendingProviders.map((provider) => (
                    <article className="booking-row" key={provider._id}>
                      <div>
                        <strong>{provider.providerProfile?.serviceType || "Provider"}</strong>
                        <h3>{provider.username}</h3>
                        <p>{provider.email} · {provider.providerProfile?.city || "City not set"}</p>
                        <div className="provider-documents">
                          <strong>Verification documents</strong>
                          {(provider.providerProfile?.documents || []).map((document, index) => (
                            document.url
                              ? <a href={document.url} target="_blank" rel="noreferrer" key={`${document.url}-${index}`}>{document.name || "View document"}</a>
                              : <span key={index}>{document.name || "Document URL unavailable"}</span>
                          ))}
                          {(provider.providerProfile?.documents || []).length === 0 && <span>No documents uploaded.</span>}
                        </div>
                      </div>
                      <div className="booking-row-status">
                        <button type="button" onClick={() => handleProviderVerification(provider._id, "verified")}>Verify</button>
                        <button type="button" onClick={() => handleProviderVerification(provider._id, "rejected")}>Reject</button>
                      </div>
                    </article>
                  ))}
                </section>
              )}

              {activePage === "profile" && (
                <section className="page-section">
                  <div className="section-heading"><div><p className="eyebrow">YOUR ACCOUNT</p><h1>Edit profile</h1></div></div>
                  <p className="form-subtitle profile-intro">Change your username and profile photo. Other account details are read-only.</p>
                  <form className="profile-form" onSubmit={handleProfileSave}>
                    <div className="profile-avatar-editor">
                      <span className="profile-avatar-preview">
                        {profileImagePreview
                          ? <img src={profileImagePreview} alt={`${user.username}'s profile`} />
                          : user.username.slice(0, 1).toUpperCase()}
                      </span>
                      <label>{t("Profile image")}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(event) => setProfileImage(event.target.files?.[0] || null)}
                        />
                        <small>JPG, PNG or WebP · up to 5 MB</small>
                      </label>
                    </div>
                    <label>{t("Username")}
                      <input value={profileForm.username} onChange={(event) => setProfileForm((current) => ({ ...current, username: event.target.value }))} minLength="2" required />
                    </label>
                    <dl className="profile-readonly">
                      <div><dt>Email</dt><dd>{user.email}</dd></div>
                      {user.role === "provider" && (
                        <>
                          <div><dt>Service</dt><dd>{user.providerProfile?.serviceType || "Not set"}</dd></div>
                          <div><dt>City</dt><dd>{user.providerProfile?.city || "Not set"}</dd></div>
                        </>
                      )}
                    </dl>
                    {profileError && <p className="form-error" role="alert">{profileError}</p>}
                    {profileMessage && <p className="profile-success" role="status">{profileMessage}</p>}
                    <button className="submit-button" type="submit" disabled={profileSaving}>{profileSaving ? "Saving..." : t("Save changes")} <span aria-hidden="true">→</span></button>
                  </form>
                </section>
              )}
            </main>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell" data-theme={theme} lang={language === "ur" ? "ur" : "en"} dir={language === "ur" ? "rtl" : "ltr"}>
      <Helmet>
        <title>{pageTitle}</title>
        <meta name="description" content="Find and manage trusted services with Sahulat." />
      </Helmet>
      <section className="auth-card">
        <aside className="welcome-panel">
          <BrandMark />

          <div className="welcome-copy">
            <span className="welcome-kicker">YOUR EVERYDAY SERVICES</span>
            <h2>One place for everything you need.</h2>
            <p>
              Book trusted home and health services, manage providers, and follow
              every job in real time.
            </p>
          </div>

          <div className="sunrise-art" aria-hidden="true">
            <span className="sunrise-orbit orbit-one" />
            <span className="sunrise-orbit orbit-two" />
            <span className="sunrise-sun" />
            <span className="sunrise-horizon" />
            <span className="sunrise-hill hill-back" />
            <span className="sunrise-hill hill-front" />
          </div>

          <p className="welcome-note">
            A little more you, every day.
          </p>

          <span className="panel-decoration decoration-one" />
          <span className="panel-decoration decoration-two" />
        </aside>

        {user ? (
          <section className="dashboard-panel" aria-live="polite">
            <header className="dashboard-header">
              <div>
                <p className="eyebrow">SAHULAT {user.role.toUpperCase()} SPACE</p>
                <h1>Good to see you, {user.username}</h1>
              </div>
              <div className="dashboard-header-actions">
                <button
                  className="theme-toggle dashboard-theme-toggle"
                  type="button"
                  onClick={() => setTheme((current) => current === "light" ? "dark" : "light")}
                  aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
                >
                  <span aria-hidden="true">{theme === "light" ? "☾" : "☀"}</span>
                  {t(theme === "light" ? "Dark mode" : "Light mode")}
                </button>
                <button className="signout-button" type="button" onClick={handleSignOut}>{t("Sign out")}</button>
              </div>
            </header>

            {user.role === "provider" && user.providerProfile?.verificationStatus === "pending" && (
              <div className="notice-banner">Your provider profile is awaiting admin verification.</div>
            )}

            <div className="dashboard-layout">
              <nav className="dashboard-nav" aria-label="Dashboard pages">
                {[
                  ["overview", "Overview"],
                  ["bookings", user.role === "provider" ? "My jobs" : "Bookings"],
                  ...(user.role === "customer" ? [["new-booking", "Book a service"]] : []),
                  ...(user.role === "admin" ? [["providers", "Providers"]] : []),
                  ["profile", "Edit profile"]
                ].map(([page, label]) => (
                  <button
                    className={activePage === page ? "dashboard-nav-item active" : "dashboard-nav-item"}
                    key={page}
                    type="button"
                    onClick={() => {
                      setActivePage(page);
                      setBookingError("");
                      setProfileError("");
                      setProfileMessage("");
                    }}
                  >
                    {label}
                  </button>
                ))}
              </nav>

              <div className="dashboard-content">
                {bookingError && <p className="form-error" role="alert">{bookingError}</p>}

                {activePage === "overview" && (
                  <section>
                    <div className="dashboard-welcome">
                      <p className="eyebrow">YOUR SAHULAT AT A GLANCE</p>
                      <h2>{user.role === "provider" ? "Stay on top of your jobs." : "Everyday services, made simple."}</h2>
                      <p>Manage your bookings and account from one place.</p>
                    </div>
                    <div className="dashboard-stats">
                      <article><span>Total bookings</span><strong>{bookings.length}</strong></article>
                      <article><span>In progress</span><strong>{bookings.filter((booking) => booking.status === "In Progress").length}</strong></article>
                      <article><span>Completed</span><strong>{bookings.filter((booking) => booking.status === "Completed").length}</strong></article>
                    </div>
                    <div className="booking-list">
                      <div className="booking-list-heading">
                        <h2>Recent {user.role === "provider" ? "jobs" : "bookings"}</h2>
                        <button className="text-button" type="button" onClick={() => setActivePage("bookings")}>View all</button>
                      </div>
                      {renderBookingRows(bookings.slice(0, 3))}
                    </div>
                  </section>
                )}

                {activePage === "bookings" && (
                  <section className="booking-list">
                    <div className="booking-list-heading">
                      <h2>{user.role === "provider" ? "Available and assigned jobs" : "Your bookings"}</h2>
                      <span>{bookings.length} total</span>
                    </div>
                    {renderBookingRows(bookings)}
                  </section>
                )}

                {activePage === "new-booking" && user.role === "customer" && (
                  <section>
                    <div className="booking-list-heading"><h2>Book a service</h2></div>
                    <form className="booking-form" onSubmit={handleCreateBooking}>
                      <div className="booking-form-grid">
                        <label>Service
                          <select value={bookingForm.serviceType} onChange={(event) => setBookingForm((current) => ({ ...current, serviceType: event.target.value }))} required>
                            <option value="">Choose a service</option><option>Home service</option><option>Health appointment</option><option>Tuition</option><option>Cleaning</option><option>Electrical work</option>
                          </select>
                        </label>
                        <label>Address
                          <input value={bookingForm.address} onChange={(event) => setBookingForm((current) => ({ ...current, address: event.target.value }))} placeholder="Service address" required />
                        </label>
                        <label>Date and time
                          <input type="datetime-local" value={bookingForm.scheduledAt} onChange={(event) => setBookingForm((current) => ({ ...current, scheduledAt: event.target.value }))} required />
                        </label>
                      </div>
                      <label>Notes
                        <textarea value={bookingForm.notes} onChange={(event) => setBookingForm((current) => ({ ...current, notes: event.target.value }))} placeholder="Add useful details..." rows="3" />
                      </label>
                      <button className="submit-button" type="submit">Create booking</button>
                    </form>
                  </section>
                )}

                {activePage === "providers" && user.role === "admin" && (
                  <section className="provider-verification">
                    <div className="booking-list-heading">
                      <h2>Pending provider verification</h2><span>{pendingProviders.length} providers</span>
                    </div>
                    {pendingProviders.length === 0 ? <div className="empty-state">No providers waiting for review.</div> : pendingProviders.map((provider) => (
                      <article className="booking-row" key={provider._id}>
                        <div><strong>{provider.providerProfile?.serviceType || "Provider"}</strong><h3>{provider.username}</h3><p>{provider.email} · {provider.providerProfile?.city || "City not set"}</p></div>
                        <div className="booking-row-status">
                          <button type="button" onClick={() => handleProviderVerification(provider._id, "verified")}>Verify</button>
                          <button type="button" onClick={() => handleProviderVerification(provider._id, "rejected")}>Reject</button>
                        </div>
                      </article>
                    ))}
                  </section>
                )}

                {activePage === "profile" && (
                  <section>
                    <div className="booking-list-heading"><h2>Edit profile</h2></div>
                    <p className="form-subtitle profile-intro">Change your username and profile photo. Other account details are read-only.</p>
                    <form className="profile-form" onSubmit={handleProfileSave}>
                      <div className="profile-avatar-editor">
                        <span className="profile-avatar-preview">
                          {profileImagePreview
                            ? <img src={profileImagePreview} alt={`${user.username}'s profile`} />
                            : user.username.slice(0, 1).toUpperCase()}
                        </span>
                        <label>{t("Profile image")}
                          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setProfileImage(event.target.files?.[0] || null)} />
                          <small>JPG, PNG or WebP · up to 5 MB</small>
                        </label>
                      </div>
                      <label>Username
                        <input value={profileForm.username} onChange={(event) => setProfileForm((current) => ({ ...current, username: event.target.value }))} minLength="2" required />
                      </label>
                      <dl className="profile-readonly">
                        <div><dt>Email</dt><dd>{user.email}</dd></div>
                        {user.role === "provider" && <div><dt>Service</dt><dd>{user.providerProfile?.serviceType || "Not set"}</dd></div>}
                      </dl>
                      {profileError && <p className="form-error" role="alert">{profileError}</p>}
                      {profileMessage && <p className="profile-success" role="status">{profileMessage}</p>}
                      <button className="submit-button" type="submit" disabled={profileSaving}>{profileSaving ? "Saving..." : t("Save changes")}</button>
                    </form>
                  </section>
                )}
              </div>
            </div>
          </section>
        ) : (
          <AuthForm
            mode={mode}
            onModeChange={changeMode}
            language={language}
            onLanguageToggle={() => setLanguage((current) => current === "en" ? "ur" : "en")}
            theme={theme}
            onThemeToggle={() =>
              setTheme((current) =>
                current === "light" ? "dark" : "light"
              )
            }
            onSubmit={handleSubmit}
            onGoogleSignIn={handleGoogleSignIn}
            error={error}
            loading={loading}
          />
        )}
      </section>

      <p className="page-caption">
        <span aria-hidden="true">✳</span> A fresh start looks good on you.
      </p>
    </main>
  );
}
