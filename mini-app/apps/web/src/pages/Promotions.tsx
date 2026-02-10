import { useEffect, useState } from "react";
import Header from "../components/Header";
import { api, Promotion } from "../api";

export default function Promotions() {
  const [promos, setPromos] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getPromotions()
      .then(setPromos)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <Header title="Акции" />
      <div className="container">
        {loading && <div className="card">Загружаем акции…</div>}
        {!loading && promos.length === 0 && <div className="card">Пока нет активных акций.</div>}
        {promos.map((promo) => (
          <div key={promo.id} className="card list">
            <div className="title">{promo.title}</div>
            <div>{promo.body}</div>
            {promo.endAt && <div className="muted">Действует до {new Date(promo.endAt).toLocaleDateString()}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
