import { config } from "./config.js";

type GsErrorCode =
  | "already_booked"
  | "table_busy"
  | "not_found"
  | "unauthorized"
  | "invalid_payload";

type GsResponse<T> = {
  ok: boolean;
  error?: GsErrorCode;
} & T;

type GsReservation = {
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

type GsAvailability = {
  dateKey: string;
  busyTables: number[];
};

export type GsAdminBooking = {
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

class GsError extends Error {
  constructor(
    public code: GsErrorCode,
    message?: string
  ) {
    super(message ?? code);
  }
}

const assertConfig = () => {
  if (!config.gsWebAppUrl) {
    throw new Error("GS_WEBAPP_URL не задан");
  }
  if (!config.gsApiKey) {
    throw new Error("GS_API_KEY не задан");
  }
};

const callGs = async <T>(action: string, params: Record<string, string>) => {
  assertConfig();
  const query = new URLSearchParams({ action, key: config.gsApiKey, ...params });
  const url = `${config.gsWebAppUrl}?${query.toString()}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`GS HTTP ${response.status}`);
  }
  const data = (await response.json()) as GsResponse<T>;
  if (!data.ok) {
    throw new GsError(data.error ?? "invalid_payload");
  }
  return data;
};

export const gsBookings = {
  async getByTgId(tgid: string) {
    return callGs<{ reservation: GsReservation | null }>("getByTgId", { tgid });
  },
  async availability(datetime: string) {
    return callGs<GsAvailability>("availability", { datetime });
  },
  async create(params: { datetime: string; table: number; name: string; phone: string; tgid: string; guests: number; comment?: string; deposit?: number }) {
    return callGs<Record<string, never>>("create", {
      datetime: params.datetime,
      table: String(params.table),
      name: params.name,
      phone: params.phone,
      tgid: params.tgid,
      guests: String(params.guests),
      comment: params.comment ?? "",
      deposit: String(params.deposit ?? 0)
    });
  },
  async update(params: { datetime: string; table: number; name: string; phone: string; tgid: string; guests: number; comment?: string; deposit?: number }) {
    return callGs<Record<string, never>>("update", {
      datetime: params.datetime,
      table: String(params.table),
      name: params.name,
      phone: params.phone,
      tgid: params.tgid,
      guests: String(params.guests),
      comment: params.comment ?? "",
      deposit: String(params.deposit ?? 0)
    });
  },
  async remove(tgid: string) {
    return callGs<Record<string, never>>("delete", { tgid });
  },
  async adminListBookingsUpcoming() {
    return callGs<{ bookings: GsAdminBooking[] }>("adminListBookingsUpcoming", {});
  },
  async adminUpdateBookingByTgId(tgid: string, patch: Record<string, string | number | null>) {
    return callGs<Record<string, never>>("adminUpdateBookingByTgId", {
      tgid,
      patch: JSON.stringify(patch)
    });
  },
  async adminDeleteBookingByTgId(tgid: string) {
    return callGs<Record<string, never>>("adminDeleteBookingByTgId", { tgid });
  },
  isGsError(error: unknown): error is GsError {
    return error instanceof GsError;
  }
};
