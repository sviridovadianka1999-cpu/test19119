import { useEffect, useMemo, useState } from "react";
import Header from "../components/Header";
import { api, MenuCategory } from "../api";

export default function Menu() {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    api
      .getMenu()
      .then(setCategories)
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    if (!query) return categories;
    const q = query.toLowerCase();
    return categories
      .map((category) => ({
        ...category,
        items: category.items.filter((item) => item.name.toLowerCase().includes(q))
      }))
      .filter((category) => category.items.length > 0);
  }, [categories, query]);

  return (
    <div className="menu-screen">
      <Header title="Барная карта" />
      <div className="container menu-container">
        <input className="input menu-search" placeholder="Поиск по названию" value={query} onChange={(e) => setQuery(e.target.value)} />
        {loading && <div className="card">Загружаем меню…</div>}
        {!loading && filtered.length === 0 && <div className="card">Меню скоро появится.</div>}
        {filtered.map((category) => (
          <div key={category.id} className="card list menu-category-card">
            <div className="title">{category.name}</div>
            {category.items.map((item) => (
              <div key={item.id} className="card menu-item-card">
                <div>
                  {item.name}
                  {item.isNew && <span className="tag">new</span>}
                  {item.isHit && <span className="tag">hit</span>}
                </div>
                <div className="menu-item-description">{item.description ?? "Описание скоро появится."}</div>
                <strong>{item.price} ₽</strong>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
