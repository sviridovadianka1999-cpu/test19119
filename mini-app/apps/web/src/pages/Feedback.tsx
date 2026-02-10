import { useState } from "react";
import Header from "../components/Header";
import { api } from "../api";

export default function Feedback() {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [contact, setContact] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    setStatus(null);
    try {
      await api.sendFeedback({ rating, comment, contact: contact || undefined });
      setStatus("Спасибо за отзыв!");
    } catch {
      setStatus("Не удалось отправить отзыв.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <Header title="Оставить отзыв" />
      <div className="container">
        <div className="card list">
          <div className="title">Оцените нас</div>
          <input
            className="input"
            type="number"
            min={1}
            max={5}
            value={rating}
            onChange={(e) => setRating(Number(e.target.value))}
          />
          <textarea
            className="input"
            placeholder="Комментарий"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <input
            className="input"
            placeholder="Контакт (опционально)"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
          />
          {status && <div className="muted">{status}</div>}
          <button className="button block" onClick={submit} disabled={loading}>
            {loading ? "Отправляем..." : "Отправить"}
          </button>
          <div className="muted">Также можно оставить отзыв на внешних площадках.</div>
        </div>
      </div>
    </div>
  );
}
