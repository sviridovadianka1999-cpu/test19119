const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4000";

export type Table = {
  id: string;
  number: number;
  capacityMax: number;
  positionMeta: { x: number; y: number; w: number; h: number; label: string };
};

export type Reservation = {
  id: string;
  startAt: string;
  endAt: string;
  guestCount: number;
  deposit: number;
  status: "pending" | "confirmed" | "cancelled" | "no_show";
  table: Table;
};

export type EventItem = {
  id: string;
  title: string;
  startAt: string;
  imageUrl?: string;
  description?: string;
};

export type PostItem = {
  id: string;
  title: string;
  body: string;
  eventDate: string;
  category?: "news" | "parties" | "promotions";
  entryType?: "free" | "paid";
  entryPrice?: number | null;
  imageUrl?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  pinned?: boolean;
  isActive?: boolean;
  sortOrder?: number;
};

export type AfishaItem = {
  id: string;
  body: string;
  imageUrl?: string;
};

export type Promotion = {
  id: string;
  title: string;
  body: string;
  endAt?: string | null;
};

export type MenuCategory = {
  id: string;
  name: string;
  items: MenuItem[];
};

export type MenuItem = {
  id: string;
  name: string;
  description?: string;
  price: number;
  isNew: boolean;
  isHit: boolean;
};

export type AdminBooking = {
  datetime: string;
  dateKey: string;
  table: number;
  name: string;
  phone: string;
  tgid: string;
  guests: number;
  comment?: string;
  deposit?: number;
};

export type BanquetLeadItem = {
  id: string;
  date: string;
  guestCount: number;
  budget?: number | null;
  contact: string;
  comment?: string | null;
  confirmed?: boolean;
};

let authToken = "";

export function setToken(token: string) {
  authToken = token;
}

async function request<T>(path: string, options?: RequestInit) {
  const headers: HeadersInit = { "Content-Type": "application/json" };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error ?? "request_failed");
  }
  return response.json() as Promise<T>;
}

async function requestForm<T>(path: string, body: FormData) {
  const headers: HeadersInit = {};
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const response = await fetch(`${API_BASE}${path}`, { method: "POST", body, headers });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    if (payload?.error && payload?.row) {
      throw new Error(`${payload.error}:row_${payload.row}`);
    }
    throw new Error(payload.error ?? "request_failed");
  }
  return response.json() as Promise<T>;
}

export const api = {
  authTelegram: (initData?: string, devUser?: { id: number; first_name?: string; last_name?: string }) =>
    request<{ token: string; user: { name?: string } }>("/auth/telegram", {
      method: "POST",
      body: JSON.stringify({ initData, devUser })
    }),
  getTables: () => request<Table[]>("/tables"),
  getAvailability: (date: string, time: string, guestCount: number) =>
    request<{ items: { tableId: string; status: string; reason: string }[] }>(
      `/availability?date=${encodeURIComponent(date)}&time=${encodeURIComponent(time)}&guestCount=${guestCount}`
    ),
  createReservation: (payload: {
    date: string;
    time: string;
    guestCount: number;
    tableId: string;
    name: string;
    phone: string;
    comment?: string;
    deposit?: number;
  }) =>
    request<{ reservation: Reservation }>("/reservations", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  getMyReservations: () => request<Reservation[]>("/reservations/my"),
  cancelReservation: (id: string) =>
    request<{ reservation: Reservation }>(`/reservations/${id}/cancel`, { method: "POST" }),
  getEvents: () => request<EventItem[]>("/events"),
  getPosts: () => request<PostItem[]>("/posts"),
  getPost: (id: string) => request<PostItem>(`/posts/${id}`),
  getAfisha: () => request<AfishaItem[]>("/afisha"),
  getPromotions: () => request<Promotion[]>("/promotions"),
  getMenu: () => request<MenuCategory[]>("/menu"),
  getLoyalty: () => request<{ balance: number; history: { id: string; delta: number; note?: string }[] }>("/loyalty"),
  sendBanquet: (payload: { date: string; guestCount: number; budget?: number; contact: string; comment?: string }) =>
    request<{ lead: { id: string } }>("/banquet-leads", { method: "POST", body: JSON.stringify(payload) }),
  sendFeedback: (payload: { rating: number; comment?: string; contact?: string }) =>
    request<{ feedback: { id: string } }>("/feedback", { method: "POST", body: JSON.stringify(payload) }),
  adminReservations: () => request<AdminBooking[]>("/admin/reservations"),
  adminReservationStatus: (id: string, status: string) =>
    request(`/admin/reservations/${id}/status`, { method: "POST", body: JSON.stringify({ status }) }),
  adminUpdateReservationByTgId: (tgId: string, patch: Record<string, string | number | null>) =>
    request(`/admin/reservations/${tgId}/update`, { method: "POST", body: JSON.stringify({ patch }) }),
  adminDeleteReservationByTgId: (tgId: string) => request(`/admin/reservations/${tgId}`, { method: "DELETE" }),
  adminPosts: () => request<PostItem[]>("/admin/posts"),

  adminUploadImage: (file: File) => {
    const body = new FormData();
    body.append("file", file);
    return requestForm<{ imageUrl: string }>("/admin/uploads/image", body);
  },
  adminCreatePost: (payload: {
    title: string;
    body: string;
    eventDate: string;
    category: "news" | "parties" | "promotions";
    entryType?: "free" | "paid";
    entryPrice?: number | null;
    imageUrl?: string;
    buttonLabel?: string;
    buttonUrl?: string;
    pinned?: boolean;
    isActive?: boolean;
  }) => request<PostItem>("/admin/posts", { method: "POST", body: JSON.stringify(payload) }),
  adminUpdatePost: (
    id: string,
    payload: {
      title: string;
      body: string;
      eventDate: string;
      category: "news" | "parties" | "promotions";
      entryType?: "free" | "paid";
      entryPrice?: number | null;
      imageUrl?: string;
      buttonLabel?: string;
      buttonUrl?: string;
      pinned?: boolean;
      isActive?: boolean;
    }
  ) => request<PostItem>(`/admin/posts/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  adminDeletePost: (id: string) => request(`/admin/posts/${id}`, { method: "DELETE" }),
  adminMovePost: (id: string, direction: "up" | "down") =>
    request(`/admin/posts/${id}/move`, { method: "POST", body: JSON.stringify({ direction }) }),
  adminAfisha: () => request<AfishaItem[]>("/admin/afisha"),
  adminCreateAfisha: (payload: { body: string; imageUrl?: string }) =>
    request<AfishaItem>("/admin/afisha", { method: "POST", body: JSON.stringify(payload) }),
  adminUpdateAfisha: (id: string, payload: { body: string; imageUrl?: string }) =>
    request<AfishaItem>(`/admin/afisha/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  adminDeleteAfisha: (id: string) => request(`/admin/afisha/${id}`, { method: "DELETE" }),
  adminPromotions: () => request<Promotion[]>("/admin/promotions"),
  adminCreatePromotion: (payload: { title: string; body: string; endAt?: string }) =>
    request<Promotion>("/admin/promotions", { method: "POST", body: JSON.stringify(payload) }),
  adminDeletePromotion: (id: string) => request(`/admin/promotions/${id}`, { method: "DELETE" }),
  adminMenu: () => request<MenuCategory[]>("/admin/menu"),
  adminClearMenu: () => request<{ ok: true }>("/admin/menu/clear", { method: "POST" }),
  adminImportMenu: (file: File) => {
    const body = new FormData();
    body.append("file", file);
    return requestForm<{ ok: true }>("/admin/menu/import", body);
  },
  adminCreateCategory: (payload: { name: string }) =>
    request<MenuCategory>("/admin/menu/category", { method: "POST", body: JSON.stringify(payload) }),
  adminDeleteCategory: (id: string) => request(`/admin/menu/category/${id}`, { method: "DELETE" }),
  adminCreateMenuItem: (payload: {
    categoryId: string;
    name: string;
    price: number;
    description?: string;
  }) => request("/admin/menu/item", { method: "POST", body: JSON.stringify(payload) }),
  adminDeleteMenuItem: (id: string) => request(`/admin/menu/item/${id}`, { method: "DELETE" }),
  adminBanquetLeads: () => request<BanquetLeadItem[]>("/admin/banquet-leads"),
  adminConfirmBanquetLead: (id: string) => request<BanquetLeadItem>(`/admin/banquet-leads/${id}/confirm`, { method: "POST" }),
  adminDeleteBanquetLead: (id: string) => request(`/admin/banquet-leads/${id}`, { method: "DELETE" }),
  adminFeedback: () => request<any[]>("/admin/feedback")
};
