import { useState } from "react";
import Header from "../components/Header";
import { api } from "../api";

export default function BanquetLead() {
  const [date, setDate] = useState("");
  const [guestOption, setGuestOption] = useState("");
  const [guestCustom, setGuestCustom] = useState("");
  const [budget, setBudget] = useState<number | undefined>(undefined);
  const [contact, setContact] = useState("");
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const resolveGuestCount = () => {
    if (guestOption && guestOption !== "custom") {
      return Number(guestOption);
    }
    if (guestOption === "custom") {
      const value = Number(guestCustom);
      return Number.isFinite(value) && value > 0 ? value : undefined;
    }
    return undefined;
  };

  const submit = async () => {
    setLoading(true);
    setStatus(null);
    try {
      const guestsValue = resolveGuestCount();
      if (!guestsValue) {
        setStatus("Укажите количество гостей.");
        setLoading(false);
        return;
      }
      await api.sendBanquet({ date, guestCount: guestsValue, budget, contact, comment });
      setStatus("Заявка отправлена! Мы скоро свяжемся.");
    } catch (error) {
      setStatus("Не удалось отправить заявку.");
    } finally {
      setLoading(false);
    }
  };

  const guestCount = resolveGuestCount();

  return (
    <div>
      <Header title="Арендовать зал" />
      <div className="container">
        <div className="card list">
          <div className="title">Оставьте заявку</div>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="list">
            <div className="muted">Гостей</div>
            <select
              className="input"
              value={guestOption}
              onChange={(e) => {
                setGuestOption(e.target.value);
                if (e.target.value !== "custom") {
                  setGuestCustom("");
                }
              }}
            >
              <option value="">Выберите вариант</option>
              <option value="20">до 20</option>
              <option value="40">до 40</option>
              <option value="60">до 60</option>
              <option value="100">до 100</option>
              <option value="custom">Ввести вручную</option>
            </select>
            {guestOption === "custom" && (
              <input
                className="input"
                type="number"
                min={1}
                value={guestCustom}
                onChange={(e) => setGuestCustom(e.target.value)}
                placeholder="Введите число гостей"
              />
            )}
          </div>
          <input
            className="input"
            type="number"
            value={budget ?? ""}
            onChange={(e) => setBudget(e.target.value ? Number(e.target.value) : undefined)}
            placeholder="Бюджет (примерно)"
          />
          <input
            className="input"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="Номер телефона"
          />
          <textarea
            className="input"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Комментарий"
          />
          {status && <div className="muted">{status}</div>}
          <button className="button block" disabled={!date || !contact || !guestCount || loading} onClick={submit}>
            {loading ? "Отправляем..." : "Отправить"}
          </button>
        </div>
      </div>
    </div>
  );
}
