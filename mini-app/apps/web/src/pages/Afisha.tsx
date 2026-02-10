import { useEffect, useState } from "react";
import Header from "../components/Header";
import { api, AfishaItem } from "../api";

export default function Afisha() {
  const [items, setItems] = useState<AfishaItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getAfisha()
      .then(setItems)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <Header title="Афиша" />
      <div className="container">
        {loading && <div className="card">Загрузка...</div>}
        {!loading && items.length === 0 && <div className="card">Пока нет актуальной афиши.</div>}
        {items.map((item) => (
          <div key={item.id} className="card afisha-card">
            {item.imageUrl && <img src={item.imageUrl} alt="Афиша" className="afisha-image" />}
            <div className="afisha-text">{item.body}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
