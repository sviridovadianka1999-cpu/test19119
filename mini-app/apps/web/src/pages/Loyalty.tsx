import { useEffect, useState } from "react";
import Header from "../components/Header";
import { api } from "../api";

type LoyaltyState = {
  balance: number;
  history: { id: string; delta: number; note?: string }[];
};

export default function Loyalty() {
  const [data, setData] = useState<LoyaltyState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getLoyalty()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <Header title="Бонусный кабинет" />
      <div className="container">
        {loading && <div className="card">Загрузка бонусного кабинета…</div>}
        {!loading && data && (
          <>
            <div className="card list">
              <div className="title">Ваш баланс</div>
              <div style={{ fontSize: 32, fontWeight: 700 }}>{data.balance} бонусов</div>
              <p className="muted">Скоро подключим интеграцию с iiko.</p>
            </div>
            <div className="card list">
              <div className="title">История операций</div>
              {data.history.length === 0 ? (
                <p className="muted">Пока нет операций.</p>
              ) : (
                data.history.map((entry) => (
                  <div key={entry.id} className="card">
                    <div>{entry.delta > 0 ? `+${entry.delta}` : entry.delta} бонусов</div>
                    <div className="muted">{entry.note ?? "Начисление"}</div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
