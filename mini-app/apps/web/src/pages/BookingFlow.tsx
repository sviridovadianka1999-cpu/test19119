import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../components/Header";
import { api, Reservation, Table } from "../api";
import floorplan from "../assets/floorplan.svg";

type Step = "date" | "time" | "table" | "confirm" | "success" | "myBookings";

const timeSlots = ["20:00", "21:00", "22:00", "23:00", "00:00"];

export default function BookingFlow() {
  const [step, setStep] = useState<Step>("date");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState("20:00");
  const [guestCount, setGuestCount] = useState(1);
  const [tables, setTables] = useState<Table[]>([]);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [availability, setAvailability] = useState<Record<string, { status: string; reason: string }>>({});
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [myReservations, setMyReservations] = useState<Reservation[]>([]);
  const [editingReservationId, setEditingReservationId] = useState<string | null>(null);
  const [existingReservationNotice, setExistingReservationNotice] = useState(false);
  const navigate = useNavigate();

  const formatTime = (value: string) => {
    const dateValue = new Date(value);
    const hours = String(dateValue.getHours()).padStart(2, "0");
    const minutes = String(dateValue.getMinutes()).padStart(2, "0");
    return `${hours}:${minutes}`;
  };

  const formatDate = (value: string) => {
    const dateValue = new Date(value);
    const day = String(dateValue.getDate()).padStart(2, "0");
    const month = String(dateValue.getMonth() + 1).padStart(2, "0");
    const year = dateValue.getFullYear();
    return `${day}.${month}.${year}`;
  };

  const calculateDeposit = (count: number) => {
    if (count <= 0) return 0;
    if (count === 1) return 2000;
    if (count === 2) return 3000;
    if (count === 3) return 4000;
    return count * 1000;
  };

  const selectedTable = useMemo(
    () => tables.find((table) => table.id === selectedTableId) ?? null,
    [tables, selectedTableId]
  );

  useEffect(() => {
    if (!selectedTable) return;
    setGuestCount((current) => Math.min(current, selectedTable.capacityMax));
  }, [selectedTable]);

  useEffect(() => {
    api.getTables().then(setTables);
  }, []);

  useEffect(() => {
    api
      .getMyReservations()
      .then((data) => {
        if (data.length > 0) {
          setMyReservations(data);
          setExistingReservationNotice(true);
          setStep("myBookings");
        }
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    if (step !== "table") return;
    setLoading(true);
    api
      .getAvailability(date, time, guestCount)
      .then((data) => {
        const map: Record<string, { status: string; reason: string }> = {};
        data.items.forEach((item) => {
          map[item.tableId] = { status: item.status, reason: item.reason };
        });
        setAvailability(map);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [date, time, guestCount, step]);

  const handleReservation = async () => {
    setError(null);
    setLoading(true);
    try {
      if (editingReservationId) {
        await api.cancelReservation(editingReservationId);
        setEditingReservationId(null);
      }
      const result = await api.createReservation({
        date,
        time,
        guestCount,
        tableId: selectedTableId ?? "",
        name,
        phone,
        comment,
        deposit: calculateDeposit(guestCount)
      });
      setReservation(result.reservation);
      setStep("success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка бронирования");
    } finally {
      setLoading(false);
    }
  };

  const loadMyReservations = async () => {
    setLoading(true);
    const data = await api.getMyReservations();
    setMyReservations(data);
    setExistingReservationNotice(data.length > 0);
    setLoading(false);
  };

  return (
    <div>
      <Header title="Бронирование" />
      <div className="container">
        {step === "date" && (
          <div className="card list">
            <div className="title">Выбери дату</div>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <button className="button block" onClick={() => setStep("time")}>
              Далее
            </button>
            <button
              className="button secondary block"
              onClick={() => {
                setStep("myBookings");
                loadMyReservations();
              }}
            >
              Мои брони
            </button>
          </div>
        )}

        {step === "time" && (
          <div className="card list">
            <div className="title">Выбери время</div>
            <div className="grid two">
              {timeSlots.map((slot) => (
                <button
                  key={slot}
                  className={`button block ${slot === time ? "" : "secondary"}`}
                  onClick={() => setTime(slot)}
                >
                  {slot}
                </button>
              ))}
            </div>
            <button className="button block" onClick={() => setStep("table")}>
              Далее
            </button>
          </div>
        )}

        {step === "table" && (
          <div className="card list">
            <div className="title">Выбери стол</div>
            {loading && <p className="muted">Проверяем доступность…</p>}
            {error && <p className="muted">Ошибка: {error}</p>}
            <div className="table-map">
              <img src={floorplan} alt="План зала" />
              {tables.map((table) => {
                const status = availability[table.id]?.status ?? "available";
                const reason = availability[table.id]?.reason ?? "";
                return (
                  <button
                    key={table.id}
                    className={`table-spot ${status} ${selectedTableId === table.id ? "selected" : ""}`}
                    style={{
                      left: `${table.positionMeta.x}%`,
                      top: `${table.positionMeta.y}%`,
                      width: `${table.positionMeta.w}%`,
                      height: `${table.positionMeta.h}%`
                    }}
                    title={reason || undefined}
                    disabled={status !== "available"}
                    onClick={() => setSelectedTableId(table.id)}
                  >
                    #{table.number}
                  </button>
                );
              })}
            </div>
            {selectedTable && (
              <div className="card">
                <div>Стол №{selectedTable.number} • до {selectedTable.capacityMax} гостей</div>
                <div className="guest-picker">
                  <span className="muted">Сколько гостей?</span>
                  <div className="guest-picker-row">
                    {Array.from({ length: selectedTable.capacityMax }, (_, index) => index + 1).map((count) => (
                      <button
                        key={count}
                        type="button"
                        className={`guest-pill ${guestCount === count ? "selected" : ""}`}
                        onClick={() => setGuestCount(count)}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="deposit-note">Депозит: {calculateDeposit(guestCount)} ₽</div>
              </div>
            )}
            {!selectedTable && <p className="muted">Выбери стол, чтобы указать гостей.</p>}
            <button className="button block" disabled={!selectedTableId} onClick={() => setStep("confirm")}>
              Подтвердить выбор
            </button>
          </div>
        )}

        {step === "confirm" && (
          <div className="card list">
            <div className="title">Подтверждение</div>
            <div>Дата: {formatDate(`${date}T00:00:00`)}</div>
            <div>Время: {time}</div>
            <div>Гости: {guestCount}</div>
            <div>Стол: №{selectedTable?.number}</div>
            <div>Депозит: {calculateDeposit(guestCount)} ₽</div>
            <input
              className="input"
              placeholder="Имя (обязательно)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <input
              className="input"
              placeholder="Телефон (обязательно)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <textarea
              className="input"
              placeholder="Комментарий (опционально)"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
            {error && <p className="muted">Ошибка: {error}</p>}
            <button className="button block" disabled={!phone || !name || loading} onClick={handleReservation}>
              {loading ? "Отправляем..." : "Создать бронь"}
            </button>
          </div>
        )}

        {step === "success" && reservation && (
          <div className="card list">
            <div className="title">Бронь создана 🎉</div>
            <div>Стол: №{reservation.table?.number ?? selectedTable?.number ?? "—"}</div>
            <div>
              {formatDate(reservation.startAt)}, {formatTime(reservation.startAt)}
            </div>
            <button
              className="button block"
              onClick={() => {
                setStep("myBookings");
                loadMyReservations();
              }}
            >
              Мои брони
            </button>
            <button className="button secondary block" onClick={() => navigate("/")}>
              На главную
            </button>
          </div>
        )}

        {step === "myBookings" && (
          <div className="card list">
            <div className="title">Мои брони</div>
            {existingReservationNotice && <p className="muted">У тебя уже есть бронь. Можешь изменить или отменить.</p>}
            {loading && <p className="muted">Загрузка...</p>}
            {!loading && myReservations.length === 0 && <p className="muted">Активных броней пока нет.</p>}
            {myReservations.map((item) => (
              <div key={item.id} className="card">
                <div>Стол №{item.table?.number ?? "—"}</div>
                <div className="muted">
                  {formatDate(item.startAt)}, {formatTime(item.startAt)}
                </div>
                <div className="actions-row">
                  <button
                    className="button secondary"
                    onClick={async () => {
                      setLoading(true);
                      try {
                        await api.cancelReservation(item.id);
                        await loadMyReservations();
                        setEditingReservationId(null);
                      } finally {
                        setLoading(false);
                      }
                    }}
                  >
                    Отменить бронь
                  </button>
                  <button
                    className="button"
                    onClick={() => {
                      setDate(item.startAt.slice(0, 10));
                      setTime(formatTime(item.startAt));
                      setSelectedTableId(item.table?.id ?? null);
                      setGuestCount(item.guestCount);
                      setEditingReservationId(item.id);
                      setStep("date");
                    }}
                  >
                    Изменить условия
                  </button>
                </div>
              </div>
            ))}
            <button className="button secondary block" onClick={() => setStep("date")}>
              Назад к бронированию
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
